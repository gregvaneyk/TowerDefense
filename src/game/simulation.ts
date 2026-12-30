/**
 * Shared simulation timing constants.
 *
 * The browser game, the headless balance player and deterministic resume tests all advance
 * the simulation in the same fixed 1/60 s increments. Keeping this in one place prevents
 * the reference bot from drifting away from actual gameplay (it previously used 1/30 s).
 *
 * `stepGame()` still accepts larger dt values and internally sub-steps at no more than
 * 1/30 s so a slow frame or latency spike cannot tunnel enemies through effects; callers
 * that want bit-identical replay should call it with `SIMULATION_STEP` in a loop.
 */
export const SIMULATION_HZ = 60;
export const SIMULATION_STEP = 1 / SIMULATION_HZ;

/** Maximum fixed steps the browser loop will run in one animation frame (lag guard). */
export const MAX_FRAME_STEPS = 12;
