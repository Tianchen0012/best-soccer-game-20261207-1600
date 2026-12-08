// All drawing: the stands and crowd, the striped pitch with its markings, the goals and
// nets, the players and the ball, the scoreboard and clock, and the title, pause, goal
// and full-time overlays. Nothing here touches the rules; it only paints the state.

import { BALL, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { goalMouthCentre } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const BOARDS = ['MAKEFUN COLA', 'AZURE AIRLINES', 'PIXEL BOOTS', 'HARBOUR CUP', 'GREENKEEPER FC', 'NORTH STAND PIES'];
const STRIPES = 12;

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // The crowd never moves seats: one seeded scatter of dots per stand, drawn every frame.
  let seed = 1234567;
  const nextRandom = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const crowd = [];
  const crowdColours = ['#e8b4b8', '#b8c8e8', '#e8d8b4', '#b8e8c8', '#d8b8e8', '#f0e0d0', '#a8c8d8'];
  const stands = [
    { x: 8, y: 8, width: VIEW.width - 16, height: PITCH.y - 30 },
    { x: 8, y: PITCH.y + PITCH.height + 22, width: VIEW.width - 16, height: VIEW.height - (PITCH.y + PITCH.height) - 30 },
    { x: 8, y: PITCH.y - 14, width: PITCH.x - 24, height: PITCH.height + 28 },
    { x: PITCH.x + PITCH.width + 16, y: PITCH.y - 14, width: VIEW.width - (PITCH.x + PITCH.width) - 24, height: PITCH.height + 28 },
  ];
  for (const stand of stands) {
    const count = Math.floor((stand.width * stand.height) / 260);
    for (let i = 0; i < count; i += 1) {
      crowd.push({
        x: stand.x + nextRandom() * stand.width,
        y: stand.y + nextRandom() * stand.height,
        colour: crowdColours[Math.floor(nextRandom() * crowdColours.length)],
        phase: nextRandom() * Math.PI * 2,
      });
    }
  }

  function drawStands(now, excitement) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const stand of stands) {
      ctx.fillStyle = PALETTE.stand;
      roundRect(ctx, stand.x - 4, stand.y - 4, stand.width + 8, stand.height + 8, 10);
      ctx.fill();
    }
    for (let i = 0; i < crowd.length; i += 1) {
      const dot = crowd[i];
      const jump = excitement > 0 ? Math.abs(Math.sin(now * 9 + dot.phase)) * 7 * excitement : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Advertising boards between the stands and the pitch.
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < BOARDS.length; i += 1) {
      const x = 110 + i * 210;
      ctx.fillStyle = PALETTE.board;
      roundRect(ctx, x, PITCH.y - 22, 190, 16, 4);
      ctx.fill();
      roundRect(ctx, x, PITCH.y + PITCH.height + 6, 190, 16, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.boardText;
      ctx.fillText(BOARDS[i], x + 95, PITCH.y - 13);
      ctx.fillText(BOARDS[(i + 3) % BOARDS.length], x + 95, PITCH.y + PITCH.height + 15);
    }
  }

  function drawPitch() {
    const stripeWidth = PITCH.width / STRIPES;
    for (let i = 0; i < STRIPES; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + i * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal boxes and spots, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 118), PITCH.y + PITCH.height / 2 - 150, 118, 300);
      ctx.strokeRect(Math.min(x0, x0 + dir * 56), PITCH.y + PITCH.height / 2 - 92, 56, 184);
      ctx.beginPath();
      ctx.arc(x0 + dir * 82, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoal(team) {
    const centre = goalMouthCentre(team);
    const x0 = team === 0 ? centre.x - GOAL.depth : centre.x;
    const top = centre.y - GOAL.mouth / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + (GOAL.depth / 5) * i, top);
      ctx.lineTo(x0 + (GOAL.depth / 5) * i, top + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0, top + (GOAL.mouth / 8) * i);
      ctx.lineTo(x0 + GOAL.depth, top + (GOAL.mouth / 8) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.post;
    ctx.lineWidth = GOAL.post;
    ctx.beginPath();
    ctx.moveTo(centre.x, top);
    ctx.lineTo(centre.x, top + GOAL.mouth);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(centre.x, top);
    ctx.lineTo(team === 0 ? centre.x - GOAL.depth : centre.x + GOAL.depth, top);
    ctx.moveTo(centre.x, top + GOAL.mouth);
    ctx.lineTo(team === 0 ? centre.x - GOAL.depth : centre.x + GOAL.depth, top + GOAL.mouth);
    ctx.stroke();
  }

  function drawShadow(x, y, radius) {
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayers(state, now) {
    for (const player of state.players) {
      const team = TEAMS[player.team];
      const shirt = player.index === 0 ? team.keeperShirt : team.shirt;
      const ring = player.index === 0 ? '#ffffff' : team.shirtDark;
      drawShadow(player.x, player.y + 11, 13);
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ring;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Facing tick: which way the player is running.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(player.x + player.facing.x * 10, player.y + player.facing.y * 10);
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = player.index === 0 ? '#20242e' : '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.index + 1), player.x, player.y + 0.5);
      // The player you drive gets a ring and a marker.
      if (state.controlled === player) {
        const pulse = 1 + 0.12 * Math.sin(now * 6);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 19 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(player.x - 7, player.y - 30);
        ctx.lineTo(player.x + 7, player.y - 30);
        ctx.lineTo(player.x, player.y - 21);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z * 0.35;
    for (let i = 0; i < ball.trail.length; i += 1) {
      const point = ball.trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (0.22 * i) / ball.trail.length})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const groundScale = Math.max(0.55, 1 - ball.z / 500);
    drawShadow(ball.x, ball.y + 4, 9 * groundScale);
    const radius = BALL.radius * (1 + ball.z / 700);
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32,36,46,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballPatch;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - radius * 0.55, (ball.y - lift) - radius * 0.4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + radius * 0.55, (ball.y - lift) + radius * 0.4, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const width = 460;
    const x = (VIEW.width - width) / 2;
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, x, 10, width, 58, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.textAlign = 'right';
    ctx.fillText(TEAMS[0].name.toUpperCase(), x + 168, 32);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS[1].name.toUpperCase(), x + width - 168, 32);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + width / 2, 31);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = state.clock <= 15 && state.phase === 'play' ? '#ff9d5c' : PALETTE.muted;
    ctx.fillText(formatClock(state.clock), x + width / 2, 56);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('HARBOUR CUP', 14, 26);
    ctx.fillText(`MATCH ${formatClock(MATCH_SECONDS)}`, 14, 46);
  }

  function drawStamina(state) {
    const player = state.controlled;
    if (!player || state.phase === 'fulltime') return;
    const x = 14;
    const y = VIEW.height - 34;
    ctx.fillStyle = 'rgba(16,24,39,0.85)';
    roundRect(ctx, x, y, 210, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#243449';
    roundRect(ctx, x + 52, y + 7, 146, 8, 4);
    ctx.fill();
    ctx.fillStyle = player.stamina > 30 ? '#5fd68a' : '#ff9d5c';
    roundRect(ctx, x + 52, y + 7, Math.max(4, 146 * (player.stamina / 100)), 8, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPRINT', x + 8, y + 12);
  }

  function drawCharge(state, charge) {
    const player = state.controlled;
    if (!player || !charge || !charge.held || charge.amount <= 0.02) return;
    const x = player.x - 30;
    const y = player.y - 52;
    ctx.fillStyle = 'rgba(16,24,39,0.85)';
    roundRect(ctx, x, y, 60, 10, 5);
    ctx.fill();
    ctx.fillStyle = charge.amount > 0.66 ? '#ff5c47' : charge.amount > 0.33 ? '#f2c230' : '#5fd68a';
    roundRect(ctx, x + 2, y + 2, 56 * charge.amount, 6, 3);
    ctx.fill();
  }

  function drawCentrePanel(lines, title, titleColour) {
    const width = 560;
    const height = 96 + lines.length * 30;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2 - 20;
    ctx.fillStyle = 'rgba(10,16,30,0.88)';
    roundRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = titleColour || PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(title, VIEW.width / 2, y + 44);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, y + 88 + i * 30);
    });
  }

  function draw(state, screen, extras = {}) {
    const now = extras.now ?? 0;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawStands(now, state.crowdExcitement);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    drawPlayers(state, now);
    drawBall(state);
    drawScoreboard(state);
    drawStamina(state);
    drawCharge(state, extras.charge);

    if (state.phase === 'kickoff' && screen === SCREEN_PLAY) {
      const count = Math.ceil(state.phaseTimer);
      ctx.fillStyle = 'rgba(10,16,30,0.45)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 84px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(count > 0 ? String(count) : 'GO!', VIEW.width / 2, VIEW.height / 2 - 30);
      ctx.font = `19px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(state.kickoffTeam === 0 ? 'Azure Coast to kick off' : 'Ember Rovers to kick off', VIEW.width / 2, VIEW.height / 2 + 36);
    }

    if (state.phase === 'goal' && screen === SCREEN_PLAY) {
      const goal = state.lastGoal;
      const scorer = TEAMS[goal.team];
      const pop = 1 + 0.08 * Math.sin(now * 10);
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2 - 40);
      ctx.scale(pop, pop);
      ctx.fillStyle = scorer.shirt;
      ctx.font = `bold 92px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GOAL!', 0, 0);
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 24px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${scorer.name} — ${state.score[0]} : ${state.score[1]}`, VIEW.width / 2, VIEW.height / 2 + 44);
    }

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(10,16,30,0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCentrePanel(
        [
          'Harbour Cup — Azure Coast vs Ember Rovers, 5-a-side, two minutes',
          'WASD / arrows to move · SHIFT to sprint · SPACE tap to pass, hold to shoot',
          'Click to shoot at the pointer · Q to switch player · P to pause · M to mute',
          extras.best > 0 ? `Your best against the Rovers: ${extras.best}` : 'First match — make it count',
          'Press SPACE or click to kick off',
        ],
        "STRIKER'S GREEN",
        PALETTE.gold,
      );
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10,16,30,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCentrePanel(['The clock is stopped.', 'Press P or SPACE to carry on.'], 'PAUSED');
    } else if (screen === SCREEN_OVER) {
      const [home, away] = state.score;
      const totalPossession = Math.max(1, state.stats.possession[0] + state.stats.possession[1]);
      const homePossession = Math.round((state.stats.possession[0] / totalPossession) * 100);
      const result = home > away ? 'AZURE COAST WIN!' : away > home ? 'EMBER ROVERS WIN' : 'A DRAW';
      ctx.fillStyle = 'rgba(10,16,30,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCentrePanel(
        [
          `${TEAMS[0].name} ${home} — ${away} ${TEAMS[1].name}`,
          `Shots ${state.stats.shots[0]} — ${state.stats.shots[1]}   ·   Possession ${homePossession}% — ${100 - homePossession}%`,
          extras.best > 0 ? `Your best against the Rovers: ${extras.best}` : '',
          'Press R to play again',
        ].filter((line) => line !== ''),
        result,
        home > away ? PALETTE.gold : PALETTE.text,
      );
    }
  }

  return { draw, formatClock };
}
