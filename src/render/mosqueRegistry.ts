// Dispatch and asset capture register the artwork before drawing the town.
export let mosqueArt: typeof import("./mosque") | undefined;
export function installMosques(art: NonNullable<typeof mosqueArt>) {
  mosqueArt = art;
}
