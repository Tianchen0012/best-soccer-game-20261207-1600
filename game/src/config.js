// Striker's Green — every tuning number, colour and team fact in one place.
// The match is played on a fixed 1280x720 logical pitch; the renderer scales it to the
// window, so no rule below depends on the screen size.

/** Logical canvas size. */
export const VIEW = { width: 1280, height: 720 };

/** The striped playing surface, inside the stands. Goals sit on its left and right edges. */
export const PITCH = { x: 76, y: 96, width: 1128, height: 528 };
export const GOAL = { mouth: 150, depth: 30, post: 5 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time; the clock only runs while the ball is live. */
export const MATCH_SECONDS = 120;

/** Seconds of the kick-off countdown, and of the goal celebration before the next kick-off. */
export const KICKOFF_SECONDS = 1.4;
export const GOAL_BANNER_SECONDS = 2.4;

export const PLAYER = {
  radius: 13,
  /** Outfield top speed; keepers are a touch slower, sprinting a touch faster. */
  speed: 235,
  keeperSpeed: 205,
  sprintMultiplier: 1.38,
  dribbleMultiplier: 0.82,
  /** How far ahead of a dribbling player the ball sits. */
  dribbleGap: 17,
  /** A pass or shot only connects inside this reach. */
  catchRadius: 22,
  keeperCatchRadius: 28,
  /** Sprint drains this much stamina a second, and it comes back this fast at rest. */
  sprintDrain: 30,
  staminaRegen: 18,
  /** How long a tackled carrier keeps the ball safe from an instant re-steal. */
  stealShield: 0.5,
  /** Seconds an opponent must stay tight on the carrier before the ball pops loose. */
  pressToSteal: 0.38,
};

export const BALL = {
  radius: 8,
  /** Rolling drag per second, as a decay rate. */
  drag: 0.55,
  /** Fastest a shot may travel. */
  maxSpeed: 820,
  /** How high a full-power shot lifts, in pixels per second of rise. */
  liftSpeed: 300,
  /** Gravity on the ball's lift, pixels per second squared. */
  liftGravity: 950,
  /** A ball higher than this cannot be trapped or tackled. */
  trapHeight: 20,
};

/** A pass flies at this speed plus a share of the distance, capped by BALL.maxSpeed. */
export const PASS = { baseSpeed: 500, perPixel: 0.35 };
/** A shot flies at this speed at no charge, rising to the max at full charge. */
export const SHOT = { minSpeed: 620, maxSpeed: 820, chargeSeconds: 0.7 };

/** How often each AI player rethinks its target, in seconds (staggered by shirt number). */
export const AI_THINK_SECONDS = 0.12;

export const TEAMS = [
  {
    id: 0,
    name: 'Azure Coast',
    short: 'AZR',
    /** Attacks the right-hand goal. */
    attacks: 1,
    shirt: '#2f7fe0',
    shirtDark: '#1d5cb0',
    shorts: '#eef3fa',
    keeperShirt: '#f2c230',
    keeperShorts: '#20242e',
  },
  {
    id: 1,
    name: 'Ember Rovers',
    short: 'EMB',
    /** Attacks the left-hand goal. */
    attacks: -1,
    shirt: '#e04a38',
    shirtDark: '#a92e20',
    shorts: '#20242e',
    keeperShirt: '#37b06a',
    keeperShorts: '#eef3fa',
  },
];

/**
 * Home spots, as fractions of the pitch from the team's own goal line: keeper, two
 * defenders, one midfielder, one forward. The second team mirrors these.
 */
export const FORMATION = [
  { x: 0.05, y: 0.5, role: 'keeper' },
  { x: 0.24, y: 0.2, role: 'defender' },
  { x: 0.24, y: 0.8, role: 'defender' },
  { x: 0.46, y: 0.5, role: 'midfielder' },
  { x: 0.68, y: 0.5, role: 'forward' },
];

export const PALETTE = {
  backdrop: '#0d1526',
  stand: '#141d33',
  standDark: '#0f1729',
  board: '#1c2947',
  boardText: '#9fb4dd',
  stripeA: '#3d9e4d',
  stripeB: '#359245',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f4f6f8',
  ball: '#f8f9fa',
  ballPatch: '#20242e',
  hud: '#101827',
  hudEdge: '#2b3a55',
  text: '#f2f5fa',
  muted: '#aeb9cc',
  gold: '#f2c230',
  shadow: 'rgba(8,12,20,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (your score against the Rovers) is kept between visits. */
export const BEST_KEY = 'strikers-green.best';
