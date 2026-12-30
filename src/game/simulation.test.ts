import { describe, expect, it } from 'vitest';
import { createGame, drainEvents, placeTower, startNextWave, stepGame } from './engine';
import { MAX_FRAME_STEPS, SIMULATION_HZ, SIMULATION_STEP } from './simulation';
import type { GameState } from './types';

describe('shared simulation timestep', () => {
  it('is the documented 60 Hz fixed step used by the app and balance player', () => {
    expect(SIMULATION_HZ).toBe(60);
    expect(SIMULATION_STEP).toBeCloseTo(1 / 60, 15);
    expect(MAX_FRAME_STEPS).toBe(12);
  });

  it('replays the same state identically at the shared timestep', () => {
    const seed = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    seed.gold = 5000;
    placeTower(seed, 'ranger', 9, 5);
    placeTower(seed, 'mortar', 14, 5);
    placeTower(seed, 'frost', 21, 6);
    startNextWave(seed);
    for (let i = 0; i < 420; i++) {
      stepGame(seed, SIMULATION_STEP);
      drainEvents(seed);
    }
    const clone = JSON.parse(JSON.stringify(seed)) as GameState;
    for (let i = 0; i < 900; i++) {
      stepGame(seed, SIMULATION_STEP);
      stepGame(clone, SIMULATION_STEP);
      drainEvents(seed);
      drainEvents(clone);
    }
    expect(clone).toEqual(seed);
  });
});
