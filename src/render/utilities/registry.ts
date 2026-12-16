// Registered with the response kit and capture entry before a playable town is drawn.
export let utilities: typeof import("./art") | undefined;
export function installUtilities(art: NonNullable<typeof utilities>) {
  utilities = art;
}
