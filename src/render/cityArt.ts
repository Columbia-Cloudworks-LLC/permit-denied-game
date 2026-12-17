// Loaded alongside the storefront painters for gameplay, captures and the designer.
// No atlas landmarks are drawn on the title screen.
type CityArt = typeof import('./cityDecor') & typeof import('./monument');
export let cityArt: CityArt | undefined;
export function registerCityArt(art: CityArt) {
  cityArt = art;
}
