// The brains of every player the human does not control. Each one rethinks its target a
// few times a second and then just runs at it: chase the ball, hold a shape, cover the goal,
// or carry the ball upfield and shoot. Keepers live on their line and only come out when
// the ball is close and dangerous.
//
// The world hands the AI a read of the match (`view`): the ball, both teams, who owns the
// ball, and the goal each team attacks. The AI answers with a movement vector per player
// and, for a carrier, whether to shoot or pass and where.

import { FORMATION, GOAL, PITCH, SHOT } from './config.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a player stands at home, given its team (0 attacks right, 1 attacks left). */
export function homeSpot(team, index) {
  const spot = FORMATION[index];
  const x = team === 0 ? spot.x : 1 - spot.x;
  return {
    x: PITCH.x + x * PITCH.width,
    y: PITCH.y + spot.y * PITCH.height,
  };
}

/** The centre of the goal `team` attacks. */
export function attackGoalCentre(team) {
  return {
    x: team === 0 ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH.y + PITCH.height / 2,
  };
}

/** The centre of the goal `team` defends. */
export function ownGoalCentre(team) {
  return {
    x: team === 0 ? PITCH.x : PITCH.x + PITCH.width,
    y: PITCH.y + PITCH.height / 2,
  };
}

function nearestTo(players, point) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of players) {
    const d = distance(player, point);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return { player: best, distance: bestDistance };
}

function unit(from, to) {
  const d = distance(from, to);
  if (d < 0.001) return { x: 0, y: 0 };
  return { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
}

/** A support spot: ahead of the ball on the attacker's side, off the carrier's shoulder. */
function supportSpot(view, player) {
  const goal = attackGoalCentre(player.team);
  const ahead = 0.32;
  const x = view.ball.x + (goal.x - view.ball.x) * ahead;
  const side = player.index % 2 === 0 ? -1 : 1;
  return {
    x: clamp(x, PITCH.x + 40, PITCH.x + PITCH.width - 40),
    y: clamp(view.ball.y + side * 130, PITCH.y + 40, PITCH.y + PITCH.height - 40),
  };
}

/**
 * Decide what one player does this think. Returns { move, sprint, action } where action is
 * null or { kind: 'shoot' | 'pass', target }.
 */
export function decidePlayer(view, player, random) {
  const ball = view.ball;
  const myTeam = view.teams[player.team];
  const otherTeam = view.teams[1 - player.team];
  const iOwnIt = view.owner === player;
  const weOwnIt = view.owner && view.owner.team === player.team;
  const home = homeSpot(player.team, player.index);
  const goal = attackGoalCentre(player.team);
  const ownGoal = ownGoalCentre(player.team);

  // ---- keepers: live on the line, track the ball, come out only for a close loose ball.
  if (player.index === 0) {
    const lineX = ownGoal.x + (player.team === 0 ? 14 : -14);
    const centreY = PITCH.y + PITCH.height / 2;
    const ballNear = distance(ball, ownGoal) < 300;
    // A shot is coming at us: dive for where the ball will cross the goal line.
    const towardUs = player.team === 0 ? ball.vx < -350 : ball.vx > 350;
    if (!view.owner && towardUs && ballNear) {
      const goalX = ownGoal.x;
      const timeToLine = (goalX - ball.x) / ball.vx;
      // Only dive when there is time to get there: a point-blank shot beats any keeper.
      if (timeToLine > 0.18 && timeToLine < 0.8) {
        const crossY = clamp(ball.y + ball.vy * timeToLine, centreY - GOAL.mouth / 2 + 6, centreY + GOAL.mouth / 2 - 6);
        const diveSpot = { x: lineX, y: crossY };
        return { move: unit(player, diveSpot), sprint: true, dive: true, action: null };
      }
    }
    const target = {
      x: lineX,
      y: clamp(ball.y, centreY - GOAL.mouth / 2 + 8, centreY + GOAL.mouth / 2 - 8),
    };
    if (weOwnIt && view.owner === player) {
      return { move: { x: 0, y: 0 }, sprint: false, action: { kind: 'pass', target: myTeam[3] } };
    }
    if (!view.owner && ballNear && distance(ball, player) < 170) {
      return { move: unit(player, ball), sprint: true, action: null };
    }
    if (distance(player, target) < 6) return { move: { x: 0, y: 0 }, sprint: false, action: null };
    return { move: unit(player, target), sprint: false, action: null };
  }

  // ---- the carrier: dribble upfield, shoot in range, pass when closed down.
  if (iOwnIt) {
    const goalDistance = distance(player, goal);
    const nearestFoe = nearestTo(otherTeam, player);
    const heldFor = (view.elapsed ?? 0) - (view.ownedSince ?? 0);
    const pressured = nearestFoe.distance < 45 && heldFor > 0.6;
    if (goalDistance < 300 && Math.abs(player.y - goal.y) < 140) {
      // Most shots pick a corner; a rushed one can sail just past the post.
      const wide = random() < 0.15;
      const aimY = wide
        ? goal.y + (player.y < goal.y ? -1 : 1) * (GOAL.mouth / 2 + 14)
        : goal.y + (random() - 0.5) * (GOAL.mouth - 30);
      return { move: { x: 0, y: 0 }, sprint: false, action: { kind: 'shoot', target: { x: goal.x, y: aimY }, power: 0.6 + random() * 0.3 } };
    }
    if (pressured) {
      // Slip it to the teammate furthest from trouble, ideally ahead.
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of myTeam) {
        if (mate === player || mate.index === 0) continue;
        const foeDistance = nearestTo(otherTeam, mate).distance;
        const forward = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
        const score = foeDistance + forward * 0.8 + random() * 40;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate) return { move: { x: 0, y: 0 }, sprint: false, action: { kind: 'pass', target: bestMate } };
    }
    // A defender is closing but not on us yet: step off the direct line to shake them.
    if (nearestFoe.distance < 95) {
      const toGoal = { x: goal.x - player.x, y: (goal.y - player.y) * 0.45 };
      const goalLength = Math.hypot(toGoal.x, toGoal.y) || 1;
      const away = player.y < nearestFoe.player.y ? -1 : 1;
      const veer = {
        x: toGoal.x / goalLength,
        y: toGoal.y / goalLength + away * 0.85,
      };
      const veerLength = Math.hypot(veer.x, veer.y) || 1;
      return { move: { x: veer.x / veerLength, y: veer.y / veerLength }, sprint: true, action: null };
    }
    const drive = { x: goal.x - player.x, y: (goal.y - player.y) * 0.45 };
    const length = Math.hypot(drive.x, drive.y) || 1;
    return { move: { x: drive.x / length, y: drive.y / length }, sprint: goalDistance > 420, action: null };
  }

  // ---- we own it: the nearest outfield player supports, the rest hold a shifted shape.
  if (weOwnIt) {
    const carrier = view.owner;
    const chasers = myTeam.filter((mate) => mate.index !== 0 && mate !== carrier);
    const closest = nearestTo(chasers, carrier);
    if (closest.player === player) {
      const spot = supportSpot(view, player);
      return { move: distance(player, spot) < 8 ? { x: 0, y: 0 } : unit(player, spot), sprint: false, action: null };
    }
    const shifted = {
      x: clamp(home.x + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.35, PITCH.x + 30, PITCH.x + PITCH.width - 30),
      y: clamp(home.y + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30),
    };
    return { move: distance(player, shifted) < 8 ? { x: 0, y: 0 } : unit(player, shifted), sprint: false, action: null };
  }

  // ---- they own it: nearest presses the carrier, next covers the goal, rest hold shape.
  if (view.owner) {
    const carrier = view.owner;
    const presser = nearestTo(myTeam.filter((mate) => mate.index !== 0), carrier);
    if (presser.player === player) {
      const ahead = { x: carrier.x + carrier.vx * 0.12, y: carrier.y + carrier.vy * 0.12 };
      return { move: unit(player, ahead), sprint: distance(player, carrier) > 90, action: null };
    }
    const cover = {
      x: ownGoal.x + (player.team === 0 ? 150 : -150),
      y: clamp(carrier.y, PITCH.y + 60, PITCH.y + PITCH.height - 60),
    };
    const second = myTeam.filter((mate) => mate.index !== 0 && mate !== presser.player);
    const nearestCover = nearestTo(second, cover);
    if (nearestCover.player === player) {
      return { move: distance(player, cover) < 8 ? { x: 0, y: 0 } : unit(player, cover), sprint: false, action: null };
    }
    const shifted = {
      x: clamp(home.x + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.3, PITCH.x + 30, PITCH.x + PITCH.width - 30),
      y: clamp(home.y + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30),
    };
    return { move: distance(player, shifted) < 8 ? { x: 0, y: 0 } : unit(player, shifted), sprint: false, action: null };
  }

  // ---- loose ball: the nearest outfield player on each side chases it. A pass in flight
  // has a named receiver, who runs to meet it instead of waiting for it.
  const receiver = ball.passTarget && ball.passTarget.team === player.team ? ball.passTarget : null;
  if (receiver === player) {
    const ahead = { x: ball.x + ball.vx * 0.35, y: ball.y + ball.vy * 0.35 };
    return { move: unit(player, ahead), sprint: true, action: null };
  }
  const chaser = nearestTo(myTeam.filter((mate) => mate.index !== 0), ball);
  if (chaser.player === player) {
    const ahead = { x: ball.x + ball.vx * 0.3, y: ball.y + ball.vy * 0.3 };
    return { move: unit(player, ahead), sprint: true, action: null };
  }
  const shifted = {
    x: clamp(home.x + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.35, PITCH.x + 30, PITCH.x + PITCH.width - 30),
    y: clamp(home.y + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30),
  };
  return { move: distance(player, shifted) < 8 ? { x: 0, y: 0 } : unit(player, shifted), sprint: false, action: null };
}

/** The shot power for a carrier shooting from `distance` to goal: closer means softer. */
export function shotPowerFor(distanceToGoal) {
  const t = Math.max(0, Math.min(1, (distanceToGoal - 120) / (SHOT.maxSpeed - 120)));
  return 0.55 + 0.45 * t;
}
