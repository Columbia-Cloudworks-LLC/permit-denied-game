import { BUILDING_FILES, parseBuildingPackages, parseContentFiles, registerArchetypes } from '../archetypes';

// Only entering the campus loads these packages. They never join the public asset list.
const buildings = parseContentFiles(
  import.meta.glob<string>(['./**/*.building.json', './**/*.layout.json'], { eager: true, query: '?raw', import: 'default' }),
);
const construction = Object.fromEntries(
  Object.entries(BUILDING_FILES).filter(([file]) => file.endsWith('.construction.json')),
);
registerArchetypes(parseBuildingPackages({ ...construction, ...buildings }));
