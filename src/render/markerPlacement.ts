// Coordinates are CSS pixels in the game canvas (the desktop instrument deck is outside it).
export function markerPlacement(width: number, height: number, hud: number, touch: boolean,
    fromX: number, fromY: number, x: number, base: number, roof: number, controlFloor = 0) {
  const portrait = height > width;
  const pad = Math.min(24, width / 5);
  const right = width - pad;
  // A joint loadout can occupy two rows above the thumb area. Use the HUD's
  // measured height, including its safe-area inset, before clipping the bearing.
  const lower = touch ? Math.min(portrait ? 205 : 140, height * .39) : 26;
  const bottom = Math.max(height*.34, height-Math.max(lower,controlFloor+23));
  const upper = controlFloor ? (width<560 ? 145 : 74) : 25;
  const top = Math.min(hud + upper, height * .43, bottom - 20);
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
  let px = ox + t * dx;
  const py = oy + t * dy;
  // A shallow strip between two control rows can leave a bearing directly
  // over the cab. Slide it along the rail while preserving its true angle.
  if (touch && controlFloor && Math.abs(px-fromX) < 63 && Math.abs(py-fromY) < 52) {
    px = Math.max(left, Math.min(right, fromX + (dx < 0 ? -1 : 1)*70));
  }
  return { x: px, y: py, angle: Math.atan2(dy, dx) };
}
