import { MAPS } from '../src/game/maps';
for (const id of ['frostgate','sundered','hollowcrown'] as const) {
  const m = MAPS[id];
  console.log(id, m.pathLength.toFixed(1), m.gold, m.lives, m.hpMult, m.speedMult);
  m.terrain.forEach((r, i) => console.log(String(i).padStart(2), r));
}
