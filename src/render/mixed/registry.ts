// The response kit and the asset camera install the same drawing code.
export let mixed: typeof import("./art") | undefined;
export function installMixed(art: NonNullable<typeof mixed>) {
  mixed = art;
}
