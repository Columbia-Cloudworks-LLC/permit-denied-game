import type { Archetype } from '../world/archetypes';
export const yardLibraries: { buildings: readonly Archetype[]; grounds?: typeof import('./art').grounds } = {
  buildings: [],
};
