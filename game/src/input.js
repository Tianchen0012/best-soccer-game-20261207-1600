// Keyboard and pointer input. Held keys give a movement vector; one-shot presses (start,
// shoot, pass, pause, switch, restart) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. The mouse aims:
// where the pointer sits steers a pass or a shot, and a click shoots at that spot.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;
export const ACTION_SWITCH = 16;
export const ACTION_RESTART = 32;
export const ACTION_MUTE = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SWITCH = new Set(['KeyQ', 'Tab']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  /** Where the pointer last sat, in canvas pixels; null until the mouse moves. */
  let pointer = null;
  /** How long Space has been held, in seconds, for a charged shot. */
  let spaceHeld = 0;
  let spaceDown = false;

  function press(code) {
    if (UP.has(code)) held.up = true;
    else if (DOWN.has(code)) held.down = true;
    else if (LEFT.has(code)) held.left = true;
    else if (RIGHT.has(code)) held.right = true;
    else if (SPRINT.has(code)) held.sprint = true;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (SWITCH.has(code)) actions |= ACTION_SWITCH;
    else if (RESTART.has(code)) actions |= ACTION_RESTART;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (code === 'Space') {
      if (!spaceDown) {
        spaceDown = true;
        spaceHeld = 0;
      }
    } else return;
    return true;
  }

  function release(code) {
    if (UP.has(code)) held.up = false;
    else if (DOWN.has(code)) held.down = false;
    else if (LEFT.has(code)) held.left = false;
    else if (RIGHT.has(code)) held.right = false;
    else if (SPRINT.has(code)) held.sprint = false;
    else if (code === 'Space' && spaceDown) {
      spaceDown = false;
      // A quick tap passes; holding it charges a shot that fires on release.
      actions |= spaceHeld < 0.22 ? ACTION_PASS : ACTION_SHOOT;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (press(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    release(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.sprint = false;
    spaceDown = false;
    spaceHeld = 0;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    pointer = {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointer = {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
    actions |= ACTION_CONFIRM | ACTION_SHOOT;
  });

  return {
    /** Normalised movement vector from the held keys, or {x:0, y:0}. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    sprinting() {
      return held.sprint;
    },
    pointer() {
      return pointer;
    },
    /** Space held long enough to be a charged shot, with its 0..1 charge. */
    charge() {
      return { held: spaceDown, amount: Math.min(1, spaceHeld / 0.7) };
    },
    /** Advance the Space hold timer; call once a step with the step length. */
    tick(dt) {
      if (spaceDown) spaceHeld += dt;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
