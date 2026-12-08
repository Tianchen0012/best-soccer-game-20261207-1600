// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The match moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Switch control to the next outfield player, skipping the keeper. */
const OUTFIELD = [1, 2, 3, 4];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, createRandom(seed));
  // Paint synchronously, twice, so a headless screenshot taken after load sees the frame.
  renderer.draw(world.state, scene.screen, { best: scene.best, now: 0.6 });
  renderer.draw(world.state, scene.screen, { best: scene.best, now: 0.6 });
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and the goals.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistlePeep();
    announce('Kick-off. Azure Coast against Ember Rovers, two minutes.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const home = world.state.score[0];
    if (home > best) {
      best = home;
      saveBest(best);
    }
    const result = world.result();
    announce(`Full time. ${result.label} ${home} — ${world.state.score[1]}.`);
  }

  /** Pick the teammate the pass should find: best aligned with the aim, preferring forward. */
  function pickPassTarget(player) {
    const pointer = input.pointer();
    const move = input.move();
    const aim = pointer
      ? { x: pointer.x - player.x, y: pointer.y - player.y }
      : move.x !== 0 || move.y !== 0
        ? move
        : player.facing;
    const aimLength = Math.hypot(aim.x, aim.y) || 1;
    const aimUnit = { x: aim.x / aimLength, y: aim.y / aimLength };
    let bestMate = null;
    let bestScore = -Infinity;
    for (const mate of world.state.teams[player.team]) {
      if (mate === player || mate.index === 0) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      const alignment = (dx * aimUnit.x + dy * aimUnit.y) / dist;
      const forward = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
      const score = alignment * 2 + forward / 400 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }
    return bestMate;
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      const goal = world.state.lastGoal;
      audio.cheer();
      announce(`Goal! ${goal.team === 0 ? 'Azure Coast' : 'Ember Rovers'} — ${world.state.score[0]} : ${world.state.score[1]}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistleFullTime();
      endMatch();
    }
    if (events & EVENT_KICKOFF) audio.whistlePeep();
    if (events & EVENT_SHOT) audio.kick(0.8);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick(0.3);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    input.tick(STEP);

    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startMatch();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) startMatch();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_SWITCH && screen === SCREEN_PLAY) {
      const player = world.state.controlled;
      if (player) {
        const next = OUTFIELD[(OUTFIELD.indexOf(player.index) + 1) % OUTFIELD.length];
        world.setControlled(world.state.teams[player.team][next]);
      }
    }

    // The human's one order for this frame: move, sprint, and at most one kick.
    let order = null;
    if (screen === SCREEN_PLAY && world.state.controlled) {
      const player = world.state.controlled;
      order = { move: input.move(), sprint: input.sprinting(), action: null };
      if (world.state.ball.owner === player) {
        if (actions & ACTION_SHOOT) {
          const pointer = input.pointer();
          const charge = input.charge();
          if (pointer) {
            const dist = Math.hypot(pointer.x - player.x, pointer.y - player.y);
            order.action = { kind: 'shoot', target: pointer, power: Math.min(1, 0.55 + dist / 900) };
          } else {
            const goal = world.attackGoal();
            const aimY = goal.y + player.facing.y * 60;
            order.action = { kind: 'shoot', target: { x: goal.x, y: aimY }, power: Math.max(0.55, charge.amount) };
          }
        } else if (actions & ACTION_PASS) {
          const mate = pickPassTarget(player);
          if (mate) order.action = { kind: 'pass', target: mate };
        }
      }
    }

    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        const events = world.step(STEP, screen === SCREEN_PLAY ? order : null);
        handleEvents(events);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, {
      best,
      now: now / 1000,
      charge: screen === SCREEN_PLAY ? input.charge() : null,
    });
  }

  // Leaving the tab pauses a running match rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce("Striker's Green. Press Space or click to kick off.");
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
