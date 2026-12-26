import type { Town } from '../town';

// Simulation time pauses with the checklist. Never carry a triggered effect into a retry.
type Scene = { time: number; streetcar?: number; slab?: number };
const scenes = new WeakMap<Town, Scene>();
export function districtScene(town: Town) {
  let scene = scenes.get(town);
  if (!scene) scenes.set(town, (scene = { time: 0 }));
  return scene;
}
