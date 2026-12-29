//! How things move under a finger, by what Apple published of iOS: "Designing Fluid Interfaces"
//! (WWDC18, 803) and "Animate with springs" (WWDC23, 10158).

/**
 * A spring by how long it takes, in seconds, and how much it is held back: at 1 it stops where it
 * goes to, below it swings past.
 */
const spring = (response: number, damping: number) => ({
  stiffness: ((2 * Math.PI) / response) ** 2,
  damping: (4 * Math.PI * damping) / response,
});

/** In ms, when what a spring moves is as good as there. */
export const LANDING = 400;
/** After a press, which has no speed to go on with: nothing swings past. */
export const PRESSED = spring(LANDING / 1000, 1);
/** After a throw: one that stops dead feels broken. */
export const THROWN = spring(LANDING / 1000, 0.8);

/** How far a throw goes on, at so many points per second: as far as a scroll view would coast. */
export const projected = (velocity: number, kept = 0.998): number =>
  ((velocity / 1000) * kept) / (1 - kept);

/** How far past an end things follow a finger that is `past` it: less and less, never a wall. */
export const yielding = (past: number): number => 1 - 1 / (past * 0.55 + 1);

/** Faster than this, in points per second, a finger turns the page from wherever it is. */
const FLICK = 300;

/** What a finger leaves a page for: the one it was flicked to, else the nearest. */
export const turnedTo = (from: number, at: number, velocity: number): number => {
  if (Math.abs(velocity) > FLICK) return from - Math.sign(velocity);
  return Math.max(from - 1, Math.min(from + 1, Math.round(at)));
};

/**
 * How long a finger must be still to have stopped on purpose, in ms, after it was as fast as
 * `speed` in points per second. A hand that stops short means it; a slow one may only be slow.
 */
export const restAfter = (speed: number): number => Math.max(120, 320 - speed * 0.4);
