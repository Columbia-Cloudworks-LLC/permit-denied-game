// The dispatch and capture entries install the art before creating a playable town.
export let farms: typeof import("./art") | undefined;
export function installFarms(art: NonNullable<typeof farms>) {
  farms = art;
}
