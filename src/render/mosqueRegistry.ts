// Dispatch and asset capture register the artwork before drawing the town.
export let mosqueArt: typeof import("./mosque") | undefined;
export function installMosques(art: NonNullable<typeof mosqueArt>) {
  mosqueArt = art;
}

// Height above the deck, including the crescent and the 1.48 vertical art scale.
export function mosqueHeadroom(id: string): number {
  switch (id) {
    case "mosque-ottoman": return 14;
    case "mosque-converted":
    case "mosque-mamluk": return 12;
    case "mosque-andalusian":
    case "mosque-brick": return 10;
    case "mosque-modern": return 8;
    case "mosque-storefront": return 0;
    default: return id.startsWith("mosque-") ? 7 : 0;
  }
}
