// The match itself, with no drawing and no browser in it: the players, the ball, the
// clock, kick-offs, goals and full time. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (whistle, cheer, banner) without the
// world knowing about screens or sound. Everything random comes from the seeded random
// function passed in, so the same seed always plays the same match.

import {
  BALL, FORMATION, GOAL, GOAL_BANNER_SECONDS, KICKOFF_SECONDS, MATCH_SECONDS,
  PASS, PITCH, PLAYER, SHOT, TEAMS,
} from './config.js';
import { attackGoalCentre, decidePlayer, homeSpot } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICKOFF = 4;
export const EVENT_SHOT = 8;
export const EVENT_PASS = 16;
export const EVENT_TACKLE = 32;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pitchCentre() {
  return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
}

export function goalMouthCentre(team) {
  // The goal `team` defends: team 0 defends the left line, team 1 the right.
  return {
    x: team === 0 ? PITCH.x : PITCH.x + PITCH.width,
    y: PITCH.y + PITCH.height / 2,
  };
}

export function createWorld(random, options = {}) {
  const humanTeam = options.humanTeam ?? 0;
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = homeSpot(team, index);
      players.push({
        team,
        index,
        role: FORMATION[index].role,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        facing: { x: team === 0 ? 1 : -1, y: 0 },
        stamina: 100,
        thinkTimer: (index * 0.037) % 0.12,
        move: { x: 0, y: 0 },
        sprint: false,
        action: null,
        pressTime: 0,
        shield: 0,
      });
    }
  }
  const teams = [players.slice(0, 5), players.slice(5, 10)];

  const state = {
    players,
    teams,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, passTarget: null, ownedSince: 0, trail: [] },
    score: [0, 0],
    clock: MATCH_SECONDS,
    /** Seconds of playing time so far, for the carrier's hold timer. */
    elapsed: 0,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_SECONDS,
    kickoffTeam: 0,
    stats: { shots: [0, 0], possession: [0, 0] },
    lastGoal: null,
    /** The blue outfield player the human drives; null in demo mode. */
    controlled: null,
    /** How excited the crowd still is after a goal, 0..1, for the crowd's jump. */
    crowdExcitement: 0,
  };

  function resetPositions(kickoffTeam) {
    for (const player of players) {
      const spot = homeSpot(player.team, player.index);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.facing = { x: player.team === 0 ? 1 : -1, y: 0 };
      player.stamina = 100;
      player.pressTime = 0;
      player.shield = 0;
      player.action = null;
    }
    const centre = pitchCentre();
    const ball = state.ball;
    ball.x = centre.x;
    ball.y = centre.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    ball.owner = teams[kickoffTeam][4];
    ball.lastTouch = kickoffTeam;
    ball.passTarget = null;
    ball.ownedSince = state.elapsed;
    state.kickoffTeam = kickoffTeam;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_SECONDS;
    if (state.controlled) state.controlled = teams[humanTeam][4];
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.elapsed = 0;
    state.stats = { shots: [0, 0], possession: [0, 0] };
    state.lastGoal = null;
    state.crowdExcitement = 0;
    state.controlled = humanTeam === null ? null : teams[humanTeam][4];
    resetPositions(0);
  }

  function kickBall(player, target, speed, lift) {
    const ball = state.ball;
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = lift;
    ball.owner = null;
    ball.lastTouch = player.team;
    player.shield = PLAYER.stealShield;
  }

  function passBall(player, mate) {
    const lead = { x: mate.x + mate.vx * 0.25, y: mate.y + mate.vy * 0.25 };
    const dist = distance(state.ball, lead);
    const speed = Math.min(BALL.maxSpeed, PASS.baseSpeed + dist * PASS.perPixel);
    kickBall(player, lead, speed, 0);
    state.ball.passTarget = mate;
    return EVENT_PASS;
  }

  function shootBall(player, target, power) {
    const speed = SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * power;
    const lift = power > 0.6 ? BALL.liftSpeed * (power - 0.6) / 0.4 : 0;
    kickBall(player, target, speed, lift);
    state.stats.shots[player.team] += 1;
    return EVENT_SHOT;
  }

  function applyAction(player, action) {
    if (!action || state.ball.owner !== player) return 0;
    if (action.kind === 'pass') return passBall(player, action.target);
    if (action.kind === 'shoot') return shootBall(player, action.target, action.power ?? 0.8);
    return 0;
  }

  function movePlayer(player, dt) {
    const carrying = state.ball.owner === player;
    let speed = player.index === 0 ? PLAYER.keeperSpeed : PLAYER.speed;
    if (carrying) speed *= PLAYER.dribbleMultiplier;
    // A diving keeper throws himself across the goal at well over his normal pace.
    if (player.dive) speed *= 1.7;
    const wantSprint = player.sprint && player.stamina > 12;
    if (wantSprint) {
      speed *= PLAYER.sprintMultiplier;
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
    }
    const tx = player.move.x * speed;
    const ty = player.move.y * speed;
    const blend = 1 - Math.exp(-10 * dt);
    player.vx += (tx - player.vx) * blend;
    player.vy += (ty - player.vy) * blend;
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (Math.hypot(player.vx, player.vy) > 20) {
      const length = Math.hypot(player.vx, player.vy);
      player.facing = { x: player.vx / length, y: player.vy / length };
    }
    if (player.shield > 0) player.shield -= dt;
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.facing.x * PLAYER.dribbleGap;
      ball.y = owner.y + owner.facing.y * PLAYER.dribbleGap;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.liftGravity * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.vx *= 0.55;
      ball.vy *= 0.55;
    }
    const drag = Math.exp(-BALL.drag * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 240) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 14) ball.trail.shift();
    } else if (ball.trail.length > 0) {
      ball.trail.shift();
    }

    // Top and bottom boards: the ball stays in play.
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // The goal lines: inside the mouth is a goal, outside it the ball bounces back.
    const centreY = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - centreY) < GOAL.mouth / 2;
    if (ball.x - BALL.radius < PITCH.x) {
      if (inMouth && ball.z < 40) return scoreGoal(1);
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
      if (inMouth && ball.z < 40) return scoreGoal(0);
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    return 0;
  }

  function scoreGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    const ball = state.ball;
    state.lastGoal = { team: scoringTeam, scorer: ball.lastTouch, at: state.clock };
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_BANNER_SECONDS;
    state.crowdExcitement = 1;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    ball.passTarget = null;
    ball.x = clamp(ball.x, PITCH.x + 6, PITCH.x + PITCH.width - 6);
    return EVENT_GOAL;
  }

  function tryTrap() {
    const ball = state.ball;
    if (ball.owner || ball.z > BALL.trapHeight) return;
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (player.shield > 0) continue;
      const reach = player.index === 0 ? PLAYER.keeperCatchRadius : PLAYER.catchRadius;
      const d = distance(player, ball);
      if (d < reach && d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    if (best) {
      ball.owner = best;
      ball.lastTouch = best.team;
      ball.passTarget = null;
      ball.ownedSince = state.elapsed;
    }
  }

  function tryTackles(dt) {
    const ball = state.ball;
    if (!ball.owner) return 0;
    const carrier = ball.owner;
    for (const foe of players) {
      if (foe.team === carrier.team) continue;
      const d = distance(foe, carrier);
      if (d < 24 && ball.z < BALL.trapHeight) {
        foe.pressTime += dt;
        if (foe.pressTime > PLAYER.pressToSteal) {
          foe.pressTime = 0;
          const away = { x: foe.x - carrier.x, y: foe.y - carrier.y };
          const length = Math.hypot(away.x, away.y) || 1;
          ball.owner = null;
          ball.vx = (away.x / length) * 150 + (random() - 0.5) * 80;
          ball.vy = (away.y / length) * 150 + (random() - 0.5) * 80;
          ball.lastTouch = foe.team;
          carrier.shield = PLAYER.stealShield;
          return EVENT_TACKLE;
        }
      } else {
        foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
      }
    }
    return 0;
  }

  function switchControlIfNeeded() {
    if (!state.controlled) return;
    const ball = state.ball;
    // Always drive the carrier when your team has the ball.
    if (ball.owner && ball.owner.team === humanTeam && ball.owner.index !== 0 && ball.owner !== state.controlled) {
      state.controlled = ball.owner;
      return;
    }
    // Otherwise drive the outfield player nearest the ball when the current one is far off.
    if ((!ball.owner || ball.owner.team !== humanTeam) && distance(state.controlled, ball) > 280) {
      let best = null;
      let bestDistance = Infinity;
      for (const mate of teams[humanTeam]) {
        if (mate.index === 0) continue;
        const d = distance(mate, ball);
        if (d < bestDistance) {
          bestDistance = d;
          best = mate;
        }
      }
      if (best) state.controlled = best;
    }
  }

  function step(dt, human) {
    let events = 0;
    if (state.crowdExcitement > 0) state.crowdExcitement = Math.max(0, state.crowdExcitement - dt * 0.4);

    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        // The team that conceded kicks off.
        resetPositions(1 - state.lastGoal.team);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === PHASE_FULLTIME) return events;

    // ---- play: the clock runs, the players think and move, the ball flies.
    state.clock -= dt;
    state.elapsed += dt;
    if (state.ball.owner) state.stats.possession[state.ball.owner.team] += dt;

    const view = { ball: state.ball, teams, owner: state.ball.owner, elapsed: state.elapsed, ownedSince: state.ball.ownedSince };
    for (const player of players) {
      const isControlled = state.controlled === player;
      if (isControlled && human) {
        player.move = human.move;
        player.sprint = human.sprint;
        player.action = null;
        if (human.action) events |= applyAction(player, human.action);
      } else {
        player.thinkTimer -= dt;
        if (player.thinkTimer <= 0) {
          player.thinkTimer = 0.12 + (player.index * 0.013) % 0.05;
          const decision = decidePlayer(view, player, random);
          player.move = decision.move;
          player.sprint = decision.sprint;
          player.dive = decision.dive === true;
          player.action = decision.action;
        }
        if (player.action) {
          events |= applyAction(player, player.action);
          player.action = null;
        }
      }
      movePlayer(player, dt);
    }

    events |= updateBall(dt);
    if (events & EVENT_GOAL) return events;
    tryTrap();
    events |= tryTackles(dt);
    switchControlIfNeeded();

    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      events |= EVENT_FULLTIME;
    }
    return events;
  }

  function result() {
    const [home, away] = state.score;
    if (home > away) return { winner: 0, label: 'Azure Coast win!' };
    if (away > home) return { winner: 1, label: 'Ember Rovers win' };
    return { winner: null, label: 'A draw' };
  }

  reset();

  return {
    state,
    reset,
    resetPositions,
    step,
    result,
    /** Drive the human's player directly (used by the demo autopilot in screenshots). */
    setControlled(player) {
      state.controlled = player;
    },
    /** The goal the human team attacks, for aiming a shot. */
    attackGoal() {
      return attackGoalCentre(humanTeam);
    },
    goalMouthCentre,
  };
}
