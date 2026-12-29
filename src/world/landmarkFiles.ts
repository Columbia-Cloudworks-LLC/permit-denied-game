// Keep the raw paths relative to src/world for validation and the designer.
export const landmarkPackages = import.meta.glob<string>(
  ['./landmarkData/**/*.building.json', './landmarkData/**/*.layout.json'],
  { eager: true, query: '?raw', import: 'default' },
);
