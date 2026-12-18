// Detailed civic art is installed with gameplay and the asset camera.
// The title and lightweight previews retain the generic facade painter.
type CivicArt = Pick<typeof import("./synagogue"), "synagogueGrounds"> &
  typeof import("./sanctuaryDetails") &
  typeof import("./civicFacade") &
  typeof import("./synagogueRoof");
export let civicArt: CivicArt | undefined;
export function installCivicArt(art: CivicArt) {
  civicArt = art;
}
