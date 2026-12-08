// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by the same AI that drives the
// other players (the controlled striker is handed to decidePlayer too), so the frame is what
// a real match looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_GOAL } from './world.js';
import { decidePlayer } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 110;
const END_LIMIT_SECONDS = 400;
const SAMPLE = STEP;
/** The autopilot thinks at the same cadence as the other players, so it plays human-like. */
const AUTO_THINK_SECONDS = 0.12;
let autoTimer = 0;
let autoDecision = null;

/** The autopilot's one-step order for the controlled striker, from the AI's own brain. */
function autopilot(world, random) {
  const state = world.state;
  const player = state.controlled;
  if (!player) return null;
  autoTimer -= SAMPLE;
  if (autoTimer <= 0 || !autoDecision) {
    autoTimer = AUTO_THINK_SECONDS;
    autoDecision = decidePlayer({ ball: state.ball, teams: state.teams, owner: state.ball.owner, elapsed: state.elapsed, ownedSince: state.ball.ownedSince }, player, random);
  }
  return { move: autoDecision.move, sprint: autoDecision.sprint, action: autoDecision.action };
}

function stepMatch(world, random, seconds, stopOn) {
  let events = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    events = world.step(SAMPLE, autopilot(world, random));
    if (stopOn && events & stopOn) return events;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world, random) {
  world.reset();
  autoTimer = 0;
  autoDecision = null;
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    stepMatch(world, random, START_SECONDS, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    stepMatch(world, random, PLAY_SECONDS, 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    const events = stepMatch(world, random, GOAL_LIMIT_SECONDS, EVENT_GOAL);
    if (events & EVENT_GOAL) {
      // Freeze half a second into the celebration, while the banner is up.
      stepMatch(world, random, 0.5, 0);
      return { screen: SCREEN_PLAY, best: 0 };
    }
    // No goal in open play: stage a breakaway — the striker walks it in from close range.
    world.reset();
    const striker = world.state.teams[0][4];
    world.setControlled(striker);
    world.state.ball.owner = striker;
    world.state.phase = 'play';
    world.state.clock = 60;
    striker.x = 980;
    striker.y = 360;
    striker.facing = { x: 1, y: 0 };
    world.step(SAMPLE, {
      move: { x: 0, y: 0 },
      sprint: false,
      action: { kind: 'shoot', target: { x: 1204, y: 320 }, power: 1 },
    });
    stepMatch(world, random, 1.2, 0);
    return { screen: world.state.phase === PHASE_GOAL ? SCREEN_PLAY : SCREEN_PLAY, best: 0 };
  }
  // end: play the whole match out.
  stepMatch(world, random, END_LIMIT_SECONDS, EVENT_FULLTIME);
  const home = world.state.score[0];
  return { screen: SCREEN_OVER, best: home };
}
