import { Graphics, Rectangle } from 'pixi.js';
import { CareerStore, type DozerLoadout } from '../game/career';
import { LIVERY_NAMES } from '../game/careerShop';
import { createDozer } from '../vehicle/dozer';
import { motifs, playerPaint, savePaint, type PlayerPaint } from '../vehicle/playerPaint';
import { drawDozer, liveryColors } from '../render/vehicles';
import { dozerContact } from '../render/objectShade';
import { thumbnailRenderer } from './thumbnail';
import { btn, el, field, heading, menu, row } from './ui';
import './dozerWorkshop.css';

const presets: Record<string, PlayerPaint> = {
  Timber: { body: 0x006660, roof: 0xffc356, blade: 0x76939b, accent: 0x143331, pattern: 'Chevron' },
  Rescue: { body: 0xc52c23, roof: 0xf7e9c5, blade: 0x889da6, accent: 0xd33821, pattern: 'Twin stripes' },
  Rally: { body: 0x2651a9, roof: 0xf7f6e8, blade: 0x596f87, accent: 0x1f3249, pattern: 'Checker' },
  Dusk: { body: 0x643884, roof: 0x221f36, blade: 0x52647b, accent: 0xfb8853, pattern: 'Twin stripes' },
};
const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');

// Render the real machine (including the player's purchased gear) in the
// existing thumbnail renderer. No editor lot, extra WebGL context or sim ticks.
async function portrait(target: HTMLElement, kit: DozerLoadout, paint?: PlayerPaint, turn = 0, down = false) {
  const renderer = await thumbnailRenderer();
  if (!target.isConnected) return;
  const d = createDozer(0, 0, (turn * Math.PI) / 8);
  d.lift = down ? 0 : 1;
  d.bladeDown = down;
  d.motorTime = 1;
  d.look = {
    livery: kit.livery,
    outfit: kit.outfit,
    paint,
    wear: 0,
    aux: kit.aux?.id,
    blade: kit.blade ? 'ready' : undefined,
    bladePucks: kit.blade ? 5 : undefined,
    plates: kit.survival?.armor ? 4 : undefined,
    reinforced: (kit.survival?.armor ?? 0) >= 5,
  };
  const g = new Graphics();
  try {
    dozerContact(g, d);
    drawDozer(g, d, false, kit.bladeWidthMul);
    const b = g.getLocalBounds(),
      width = Math.max(b.width * 1.19, b.height * 1.86, 100),
      height = width * 0.69;
    const canvas = renderer.extract.canvas({
      target: g,
      frame: new Rectangle((b.minX + b.maxX - width) / 2, (b.minY + b.maxY - height) / 2, width, height),
      resolution: Math.min(9, 980 / width),
    }) as HTMLCanvasElement;
    canvas.setAttribute('aria-label', 'Bulldozer preview');
    target.replaceChildren(canvas);
  } finally {
    g.destroy();
  }
}
export function driverCard(show: () => void) {
  const kit = new CareerStore().loadout();
  const card = btn('', show, 'ad-thumb dz-card', '', 'Player bulldozer');
  const art = el('div', 'ad-art');
  card.append(art, el('strong', '', 'Player bulldozer'), el('small', '', 'Your machine'));
  void portrait(art, kit, playerPaint(kit.livery)).catch(() => {
    art.textContent = 'Preview unavailable';
  });
  return card;
}

export function dozerWorkshop(host: HTMLElement, back: () => void) {
  const kit = new CareerStore().loadout();
  const { livery } = kit;
  const [body, , roof] = liveryColors({ livery, wear: 0 });
  const base: PlayerPaint = { body, roof, blade: 0x8da4b8, accent: body, pattern: 'Solid' };
  let saved = playerPaint(livery),
    draft = saved,
    turn = 0,
    down = false;
  const canvas = el('div', 'dz-view'),
    status = el('output', 'dz-status');
  const colors = el('div', 'dz-colors'),
    presetsRow = row('dz-presets');
  const pattern = menu('Roof pattern', motifs, 'Solid', (pattern) => change({ pattern }));
  const save = btn(
    'Save to player',
    () => {
      try {
        savePaint(livery, draft);
        saved = draft;
        update();
        status.textContent = draft ? 'Saved to your bulldozer' : 'Shop paint restored';
      } catch {
        status.textContent = 'Could not save paint in this browser.';
      }
    },
    'accent',
    'Save',
  );
  const fields = new Map<keyof Omit<PlayerPaint, 'pattern'>, HTMLInputElement>();
  for (const key of ['body', 'roof', 'blade', 'accent'] as const) {
    const control = el('input');
    const name = key[0].toUpperCase() + key.slice(1);
    control.setAttribute('aria-label', name + ' color');
    control.type = 'color';
    control.oninput = () => change({ [key]: parseInt(control.value.slice(1), 16) });
    fields.set(key, control);
    colors.append(field(name, control));
  }
  for (const [name, p] of Object.entries(presets)) {
    const b = btn(name, () => {
      draft = p;
      update();
    });
    const strip = el('i');
    strip.style.background =
      'linear-gradient(90deg,' + hex(p.body) + ' 55%,' + hex(p.roof) + ' 55% 80%,' + hex(p.accent) + ' 80%)';
    b.prepend(strip);
    presetsRow.append(b);
  }
  const turnBy = (step: number) => {
    turn = (turn + 16 + step) % 16;
    render();
  };
  const angle = el('output', 'dz-angle');
  const blade = btn('Lower blade', () => {
    down = !down;
    blade.textContent = down ? 'Raise blade' : 'Lower blade';
    render();
  });
  let start = 0,
    origin = 0;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    start = e.clientX;
    origin = turn;
  };
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const next = (((origin + Math.round((e.clientX - start) / 24)) % 16) + 16) % 16;
    if (next !== turn) {
      turn = next;
      render();
    }
  };
  function render() {
    angle.textContent = turn + 1 + ' / 16';
    void portrait(canvas, kit, draft, turn, down).catch(() => {
      canvas.textContent = 'Preview unavailable';
    });
  }
  function change(values: Partial<PlayerPaint>) {
    draft = { ...(draft ?? base), ...values };
    update();
  }
  const undo = btn(
    'Revert',
    () => {
      draft = saved;
      update();
    },
    '',
    'Undo',
  );
  const shop = btn('Use shop paint', () => {
    draft = undefined;
    update();
  });
  function update() {
    const current = draft ?? base;
    for (const [key, field] of fields) field.value = hex(current[key]);
    pattern.value = current.pattern;
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    undo.disabled = save.disabled = !dirty;
    shop.disabled = !draft;
    status.textContent = dirty ? 'Unsaved paint' : draft ? 'Custom paint active' : 'Shop paint active';
    render();
  }
  host.className = 'ad-modal dz-editor';
  const label = LIVERY_NAMES[livery] ?? 'Equipped livery';
  const help = el(
    'p',
    '',
    'Saved for ' +
      label +
      ' on this browser. Switching liveries in the Heavy Shop keeps each paint job separate.',
  );
  const arrow = (step: number, label: string) => {
    const button = btn(step < 0 ? '‹' : '›', () => turnBy(step), '', '', label);
    button.setAttribute('aria-label', label);
    return button;
  };
  const showcase = row(
    'dz-stage',
    canvas,
    row('dz-orbit', arrow(-1, 'Rotate left'), angle, arrow(1, 'Rotate right'), blade),
  );
  const controls = row(
    'dz-controls',
    el('h3', '', 'Paint schemes'),
    presetsRow,
    colors,
    field('Roof pattern', pattern),
    row('dz-actions', shop, undo),
  );
  host.replaceChildren(
    heading('Player bulldozer', back),
    row('dz-body', showcase, controls),
    row('dz-footer', help, status, save),
  );
  update();
}
