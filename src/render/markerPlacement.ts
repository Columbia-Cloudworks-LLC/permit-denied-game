// Coordinates are CSS pixels in the game canvas (the desktop instrument deck is outside it).
export function markerPlacement(width: number, height: number, hud: number, touch: boolean,
    fromX: number, fromY: number, x: number, base: number, roof: number) {
  const portrait = height > width;
  const pad = Math.min(24, width / 5);
  const right = width - pad;
  const top = Math.min(hud + 25, height * .43);
  const bottom = height - (touch ? Math.min(portrait ? 205 : 140, height * .39) : 26);
  // The landscape town-view button sits above the left stick.
  const left = touch && !portrait && width > 420 ? 132 : pad;
  // Prefer a visible roof even when the base sits behind the controls. On a
  // high-rise the roof may be far away, so pin the facade near the street.
  const y = Math.max(roof - 10, base - height * .3);
  if (x >= pad && x <= right && y <= bottom && base >= top && base <= height &&
      (x >= left || y < height - 188)) {
    return { x, y: Math.max(top, y), angle: null };
  }
  // Keep the true ground bearing even when both axes overflow. Independently
  // clamping x and y would aim at a corner or give a misleading cardinal arrow.
  const ox = Math.max(left + 1, Math.min(right - 1, fromX));
  const oy = Math.max(top + 1, Math.min(bottom - 1, fromY));
  const dx = x - ox, dy = base - oy;
  const tx = dx ? ((dx > 0 ? right : left) - ox) / dx : Infinity;
  const ty = dy ? ((dy > 0 ? bottom : top) - oy) / dy : Infinity;
  const t = Math.min(tx, ty);
  return { x: ox + t * dx, y: oy + t * dy, angle: Math.atan2(dy, dx) };
}
