// Keep the repeated ./data/buildings/ prefix out of the startup bundle.
// Restore the canonical paths used by diagnostics, layout ownership and the designer.
const raw = import.meta.glob<string>(['./**/*.building.json', './**/*.layout.json'], {
  eager: true, query: '?raw', import: 'default',
});
export const buildingPackages = Object.fromEntries(
  Object.entries(raw).map(([path, text]) => ['./data/buildings/' + path.slice(2), text]),
);
