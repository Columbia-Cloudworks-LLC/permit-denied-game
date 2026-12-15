// The gameplay bundle provides the painters. The title and shared town
// generator need only the interface, including when used by the designer.
export let estate: typeof import("./art") | undefined;
export function installEstate(art: NonNullable<typeof estate>) {
  estate = art;
}
