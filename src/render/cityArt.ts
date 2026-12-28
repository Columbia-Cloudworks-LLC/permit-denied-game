// Loaded alongside the storefront painters for gameplay, captures and the designer.
// No atlas landmarks are drawn on the title screen.
type CityArt = typeof import('./deluge') &
  typeof import('./coreCollapseDraw') &
  typeof import('./coveredDamage') &
  typeof import('./damageView') &
  Pick<typeof import('./scenery/yard'), 'yardVehicle'> &
  Pick<typeof import('./scenery/service'), 'bayVehicle' | 'lumberTruck'> &
  typeof import('./parkedCar') &
  typeof import('./garage') &
  Pick<typeof import('./entryWear'), 'mountDamage'> &
  Pick<typeof import('./wallHits'), 'drawWallHits'> &
  typeof import('./nhoodOverlay') &
  Pick<typeof import('./pileHints'), 'PileHintLayer'> &
  typeof import('./ignition') &
  Pick<typeof import('./overviewMesh'), 'OverviewMesh'> &
  Pick<typeof import('./roofJobs'), 'RoofJobs'> &
  Pick<typeof import('./debugOverlay'), 'drawDebugOverlay'> &
  Pick<typeof import('./vehicles'), 'drawDozer' | 'lookKey'> &
  typeof import('./effectsDraw') &
  typeof import('./cityDecor') &
  typeof import('./civilianCars') &
  typeof import('./fleetArt') &
  typeof import('./monument') &
  typeof import('./silos') &
  typeof import('./fractureDraw') &
  typeof import('./debrisDraw') &
  typeof import('./yardBreakDraw') &
  Pick<typeof import('./looseDraw'), 'submitLoose' | 'drawLooseContact' | 'drawBladeBank'>;
export let cityArt: CityArt | undefined;
export function registerCityArt(art: CityArt) {
  cityArt = art;
}
