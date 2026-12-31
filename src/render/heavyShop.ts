import type { ShopCue } from '../audio/synth';
import './garage.css';
import { glyph } from './glyph';
import { performance, equipment } from './shopMetrics';
import { Graphics, Rectangle, type Renderer } from 'pixi.js';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { playerPaint } from '../vehicle/playerPaint';
import { drawDozer } from './vehicles';
import { SLOTS, ATTACHMENT_IDS, CORE_MAX_LEVEL, CORE_TRACKS, skunkworksUnlocked, type AttachmentId, type AttachmentTier, type CareerStore } from '../game/career';
import {
  ATTACHMENTS,
  CORE_TRACK_NAMES,
  LIVERY_NAMES,
  PRESTIGE,
  attachmentCost,
  buyAttachment,
  buyCore,
  buyPrestige,
  coreTrackCost,
  equip,
  setLivery, toggleTrim,
  type PurchaseResult,
} from '../game/careerShop';

const parts: Record<string, Parameters<typeof glyph>[0]> = {
  drivetrain:'track', ballast:'ballast', hydraulics:'hydraulic', armor:'armor', engine:'engine',
  drone:'drone', salvage:'cash', explosive_blade:'charge', jato_thrusters:'jato',
  seismic_ripper:'ripper', wrecking_harpoon:'harpoon', core:'engine', business:'cash',
  skunkworks:'jato', prestige:'paint',
};
type Tab = 'business' | 'core' | 'skunkworks' | 'prestige';
const TIER = ['—', 'Mk I', 'Mk II', 'Mk III'] as const;
const money = (n: number) => '$' + Math.floor(n).toLocaleString('en-US');

export interface HeavyShopActions {
  close(): void;
  testDrive(): void;
  click(): void;
  purchased(kind: ShopCue): void;
  previewRenderer?: Renderer;
}

/**
 * Home Yard garage with a single selected part and a live dozer preview.
 */
export class HeavyShop {
  readonly root = document.createElement('section');
  private selected = 0;
  private tab: Tab = 'core';
  private message = '';
  private fitted = false;

  constructor(host: HTMLElement, private readonly career: CareerStore, private readonly actions: HeavyShopActions) {
    this.root.className = 'overlay heavy-shop';
    this.root.setAttribute('role', 'dialog');
    this.root.tabIndex = -1;
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Heavy Shop');
    this.root.hidden = true;
    host.append(this.root);
    this.root.addEventListener('click', e => this.onClick(e));
    this.root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.actions.close(); }
    });
    career.onChange(() => { if (!this.root.hidden) this.render(); });
  }

  show(): void {
    this.message = '';
    this.fitted = false;
    this.root.hidden = false;
    this.root.style.display = 'flex';
    this.render();
    this.root.focus({ preventScroll:true });
  }

  hide(): void {
    this.root.hidden = true;
    this.root.style.display = '';
  }

  /** A two-second turntable using the real painter, with no changes to the save or live rig. */
  private preview(id: string, rotate = false): void {
    const renderer = this.actions.previewRenderer;
    const item = PRESTIGE.find(p => p.id === id);
    const compare = this.root.querySelector<HTMLButtonElement>('[data-compare]');
    if (compare) {
      compare.setAttribute('aria-pressed', String(this.fitted));
      compare.querySelector('span')!.textContent = this.fitted ? 'Fitted' : 'Preview';
      compare.title = this.fitted ? 'Preview selected part' : 'Show fitted rig';
      this.root.querySelector('.part-detail')?.classList.toggle('as-fitted', this.fitted);
    }
    if (!renderer) return;
    const slot = this.fitted ? undefined : id in LIVERY_NAMES ? 'livery' : item?.kind;
    const {livery, outfit, blade, aux} = this.career.loadout();
    const core = this.root.querySelector<HTMLElement>('[data-buy-core]')?.dataset.buyCore as (typeof CORE_TRACKS)[number] | undefined;
    const selected = this.root.querySelector<HTMLElement>('[data-buy-attachment]')?.dataset.buyAttachment;
    const attachment = this.fitted ? undefined : selected;
    const levels = { ...this.career.profile.coreUpgrades };
    if (core && !this.fitted && levels[core] < CORE_MAX_LEVEL) levels[core]++;
    const width = 1 + levels.hydraulics * .04;
    const rear = core==='ballast' || selected && selected !== 'explosive_blade';
    const bearing = rear ? 3.27 : core==='engine' || core==='armor' ? -.41 : .18;
    const d = createDozer(0,0,0);
    d.look = !slot || slot === 'yard' ? {livery, wear:0, outfit} : slot === 'livery' ? { livery:id, wear:0, outfit } :
      { livery, wear:0, outfit: { ...outfit, [slot]: id.split(':')[1] } };
    d.look.paint = playerPaint(d.look.livery);
    d.look.blade = attachment === 'explosive_blade' || blade ? 'ready' : undefined;
    d.look.aux = attachment === 'jato_thrusters' || attachment === 'seismic_ripper' || attachment === 'wrecking_harpoon' ? attachment : aux?.id;
    d.look.upgrades = levels;
    d.look.plates = levels.armor ? 4 : undefined;
    d.look.reinforced = levels.armor >= 5;
    this.root.querySelector('.shop-sample')?.remove();
    const sample = document.createElement('div');
    sample.className = 'shop-sample';
    this.root.querySelector('.turntable')!.prepend(sample);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const still = !rotate || reduced;
    const bay = sample.parentElement!;
    bay.classList.toggle('rotating', !still);
    const paint = (i: number) => {
      if (!sample.isConnected || this.root.hidden) return;
      if (i === 10) d.lastImpact = .4;
      for (let tick=0; tick<5; tick++) stepDozer(d,{ throttle:0, steer:0, blade:i>=8 && i<17 },1/60);
      d.heading = bearing + (still ? rotate ? Math.PI : 0 : i * Math.PI / 12);
      const g = new Graphics();
      try {
        // Keep fitted and preview rigs on exactly the same datum. The machined
        // rim turns with the tracks and contact shadows stay below the chassis.
        const r = 59;
        g.ellipse(0,4,r,r*.5).fill(0x10191b);
        g.ellipse(0,2,r,r*.5).fill(0x31444b);
        g.ellipse(0,0,r,r*.5).fill(0x415750).stroke({color:0x95a89a,width:.54});
        g.ellipse(0,0,r-5,(r-5)*.5).fill(0x344943).stroke({color:0x203331,width:.61});
        for (let j=0;j<36;j++) {
          const a=d.heading+j*Math.PI/18, u=Math.cos(a), v=Math.sin(a)*.5;
          g.moveTo(u*55,v*55).lineTo(u*58,v*58).stroke({color:j%3===0 ? 0xffc359 : 0x749389,width:j%3===0 ? 1.8 : .65});
        }
        for (let k=0; k<4; k++) g.ellipse(0,2,38-k*2,18-k).fill({color:0x0d1a1a,alpha:.25});
        drawDozer(g,d,false,width);
        const pad = Math.max(0,width-1.1)*23;
        const image = renderer.extract.canvas({target:g, frame:new Rectangle(-63-pad,-49-pad,126+2*pad,88+2*pad), resolution:4});
        sample.replaceChildren(image as HTMLCanvasElement);
      } finally { g.destroy(); }
      if (i<24 && !still) window.setTimeout(() => paint(i+1), 83);
      else bay.classList.remove('rotating');
    };
    paint(0);

  }

  private onClick(e: Event): void {
    const button = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    this.actions.click();
    const d = button.dataset;
    if (d.spin !== undefined) return this.preview(d.spin, true);
    if (d.compare !== undefined) {
      this.fitted = !this.fitted;
      return this.preview(d.compare);
    }
    this.fitted = false;
    if (d.part !== undefined) {
      this.selected = Number(d.part);
      this.message = '';
      return this.render();
    }
    if (d.shopClose !== undefined) return this.actions.close();
    if (d.testDrive !== undefined) return this.actions.testDrive();
    if (d.shopTab) { this.selected = 0; this.tab = d.shopTab as Tab; this.message = ''; return this.render(); }
    const removing = d.equip === 'none' || (d.trim && SLOTS.some(slot =>
      slot + ':' + this.career.profile.cosmetics.outfit?.[slot] === d.trim));
    let result: PurchaseResult | undefined;
    if (d.buyCore) result = buyCore(this.career, d.buyCore as (typeof CORE_TRACKS)[number]);
    else if (d.buyAttachment) result = buyAttachment(this.career, d.buyAttachment as AttachmentId);
    else if (d.equip) result = equip(this.career, d.equip === 'none' ? null : d.equip as AttachmentId, d.slot as 'blade' | 'aux');
    else if (d.buyPrestige) result = buyPrestige(this.career, d.buyPrestige);
    else if (d.trim) result = toggleTrim(this.career, d.trim);
    else if (d.livery) result = setLivery(this.career, d.livery);
    if (!result) return;
    if (!result.ok) {
      this.message = result.reason;
      return this.render();
    }
    const item = PRESTIGE.find(part => part.id === d.buyPrestige);
    const cue: ShopCue = d.livery || item?.kind === 'livery' ? 'spray' :
      item?.kind === 'yard' ? 'construction' : d.buyCore || d.buyAttachment ? 'wrench' : 'latch';
    const slots = this.career.profile.attachments;
    const stored = d.buyAttachment && d.buyAttachment !== slots.equippedBladeSlot && d.buyAttachment !== slots.equippedAuxSlot;
    this.message = stored ? 'Ready to equip.' : removing ? 'Removed.' :
      cue === 'spray' ? 'Paint applied.' : cue === 'construction' ? 'Range upgraded.' : 'Installed.';
    this.actions.purchased(cue);
    this.fitted = !stored;
    this.render();
    this.celebrate(cue);
  }

  private celebrate(cue: ShopCue): void {
    const bay = this.root.querySelector<HTMLElement>('.turntable')!;
    bay.dataset.install = cue;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (cue === 'wrench') {
      const sparks = document.createElement('div');
      sparks.className = 'weld';
      sparks.setAttribute('aria-hidden','true');
      for (let i = 0; i < 20; i++) {
        const spark = document.createElement('i');
        const angle = (i * 137) % 360;
        spark.style.setProperty('--angle', angle + 'deg');
        spark.style.setProperty('--travel', (28 + i * 37 % 74) + 'px');
        spark.style.animationDelay = (70 + i % 6 * 47) + 'ms';
        sparks.append(spark);
      }
      bay.append(sparks);
      sparks.addEventListener('animationend', e => {
        if (e.animationName === 'arc-fade') sparks.remove();
      });
    }

  }

  private render(): void {
    const p = this.career.profile;
    const unlocked = skunkworksUnlocked(p);
    const tabs: [Tab, string][] = [['core', 'Performance'], ['skunkworks', 'Equipment'], ['business', 'Business'], ['prestige', 'Appearance']];
    const focus = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : undefined;
    const focusKey = focus ? Object.entries(focus).map(([k, v]) => `${k}=${v}`).join(';') : '';
    const oldScroll = this.root.querySelector('.parts-list')?.scrollTop ?? 0;
    const catalog = document.createElement('div');
    catalog.innerHTML = this.tab === 'skunkworks' ? this.skunkHtml(unlocked) :
      this.tab === 'prestige' ? this.prestigeHtml() : this.coreHtml();
    const rows = [...catalog.querySelectorAll<HTMLElement>('.shop-row')];
    const row = rows[this.selected];
    const preview = row?.dataset.preview ?? '';
    const choices = rows.map((part, index) => {
      const name = part.querySelector('strong')!.textContent!;
      const id = part.querySelector<HTMLElement>('[data-buy-core]')?.dataset.buyCore ??
        part.querySelector<HTMLElement>('[data-buy-attachment]')?.dataset.buyAttachment ?? 'prestige';
      const tier = part.querySelector<HTMLElement>('[data-tier]')?.dataset.tier;
      const paint = part.dataset.preview;
      const active = part.querySelector('[data-equip="none"], [data-livery]:disabled, [data-trim]')?.textContent;
      const fitted = active==='Unequip' || active==='Painted' || active==='Remove';
      const short: Record<string,string> = {drivetrain:'Drivetrain',ballast:'Ballast',armor:'Plating',engine:'Engine',
        hydraulics:'Hydraulics',drone:'Recovery fleet',salvage:'Magnetics',explosive_blade:'Charge blade',
        jato_thrusters:'Thrusters',seismic_ripper:'Ripper',wrecking_harpoon:'Harpoon'};
      const icon = paint?.startsWith('yard:') ? 'target' : parts[id];
      return `<button type="button" data-part="${index}" aria-label="${name}" aria-pressed="${this.selected === index}">${glyph(icon)}<span>${short[id] ?? name}</span>${fitted ? '<i aria-label="Equipped">✓</i>' : tier ? '<small>'+tier+'</small>' : ''}</button>`;
    }).join('');
    const buy = row?.querySelector<HTMLButtonElement>('[data-buy-core],[data-buy-attachment],[data-buy-prestige]');
    if (buy) {
      const amount = Number(buy.dataset.price);
      const yard = buy.dataset.buyPrestige?.startsWith('yard:');
      const spec = buy.dataset.buyAttachment && ATTACHMENTS[buy.dataset.buyAttachment as AttachmentId];
      const pending = spec && (spec.slot === 'aux' ? p.attachments.equippedAuxSlot : p.attachments.equippedBladeSlot) !== spec.id;
      const stored = spec && pending && (p.attachments.unlockedTiers[spec.id] ||
        (spec.slot === 'aux' ? p.attachments.equippedAuxSlot : p.attachments.equippedBladeSlot));
      if (buy.disabled && yard && buy.textContent !== 'Built' && Number(preview.slice(5)) > p.cosmetics.yardTier+1) {
        buy.innerHTML = glyph('lock')+'Build Tier '+(Number(preview.slice(5))-1)+' first';
      } else if (buy.disabled && buy.textContent !== 'Built' && amount > p.walletBalance) {
        buy.innerHTML = glyph('cash') + (p.walletBalance ? money(amount) + ' · ' : '') + money(amount - p.walletBalance) + ' short';
        buy.title = 'Price '+money(amount);
      } else if (!buy.disabled) {
        const verb = yard ? 'Build' : buy.dataset.buyPrestige || stored ? 'Buy' : 'Install';
        buy.innerHTML = glyph(yard ? 'target' : buy.dataset.buyPrestige ? 'paint' : 'wrench') + verb + ' ' + buy.textContent;
      }
    }
    const canCompare = !!row && !preview.startsWith('yard:') && !row.querySelector('[data-livery]:disabled,[data-equip="none"]')
      && !row.querySelector('[data-buy-core][data-price="null"]') && row.querySelector('[data-trim]')?.textContent!=='Remove';
    for (const btn of row?.querySelectorAll('button[data-equip],button[data-trim],button[data-livery]') ?? []) {
      const remove = btn.textContent==='Unequip' || btn.textContent==='Remove';
      btn.innerHTML = glyph(remove ? 'cancel' : btn.hasAttribute('data-livery') ? 'paint' : 'wrench') + btn.textContent;
      if (remove) btn.className = 'secondary';
    }
    this.root.innerHTML = `<div class="panel shop-panel">
      <header class="shop-head"><div><span class="instrument-label">HOME YARD</span><h2>Heavy Shop</h2></div>
        <div class="shop-wallet"><span class="instrument-label">BANKED</span><strong>${money(p.walletBalance)}</strong></div></header>
      <nav class="shop-tabs" aria-label="Departments">${tabs.map(([id, label]) => `<button type="button" aria-pressed="${this.tab === id}" class="${this.tab === id ? 'primary' : ''}" data-shop-tab="${id}" aria-label="${label}">${glyph(parts[id])}<span>${label}</span></button>`).join('')}</nav>
      <div class="shop-body">
        <nav class="parts-list" aria-label="Parts">${choices || '<span class="parts-locked">'+glyph('lock')+'Skunkworks</span>'}</nav>
        <div class="turntable">
          ${canCompare ? '<button type="button" data-compare="'+preview+'" aria-label="Compare fitted and selected parts">'+glyph('compare')+'<span></span></button>' : ''}
          <button type="button" data-spin="${preview}" aria-label="Rotate">${glyph('angle')}<span>Rotate</span></button>
        </div>
        <section class="part-detail">${catalog.querySelector('.shop-slots')?.outerHTML ?? ''}
          ${row?.outerHTML ?? catalog.innerHTML}
          <p class="shop-message" role="status">${this.message}</p>
        </section>
      </div>
      <footer class="shop-foot"><button type="button" data-test-drive>${glyph('target')} Test Drive</button>
        <button type="button" data-shop-close>${glyph('sweep')} Roll Out</button></footer>
    </div>`;
    this.preview(preview);
    if (row?.querySelector('[data-buy-core]')) {
      const track = row.querySelector<HTMLElement>('[data-buy-core]')!.dataset.buyCore!;
      this.root.querySelector<HTMLElement>('.turntable')!.dataset.component = track;
    }
    const list = this.root.querySelector<HTMLElement>('.parts-list')!;
    list.scrollTop = focus?.shopTab ? 0 : oldScroll;
    if (focusKey) {
      const selector = Object.entries(focus!).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"]`).join('');
      const next = this.root.querySelector<HTMLElement>(selector + ':not(:disabled)') ?? list.querySelector<HTMLElement>('[aria-pressed=true]');
      next?.focus();
    }
  }

  private coreHtml(): string {
    const p = this.career.profile;
    const business = this.tab === 'business';
    return CORE_TRACKS.filter(track => track !== 'recovery' && ['salvage','drone'].includes(track) === business).map(track => {
      const level = p.coreUpgrades[track];
      const cost = coreTrackCost(track, level + 1);
      const pips = Array.from({ length: CORE_MAX_LEVEL }, (_, i) =>
        `<i class="${i < level ? 'on' : i === level ? 'gain' : ''}"></i>`).join('');
      return `<div class="shop-row"><div class="shop-row-main"><strong>${CORE_TRACK_NAMES[track]}</strong><span class="shop-level" data-tier="${level}">LVL ${level}/${CORE_MAX_LEVEL}</span>
        <div class="shop-pips" aria-hidden="true">${pips}</div>${performance(track,level)}</div>
        <button type="button" data-price="${cost}" data-buy-core="${track}" ${cost === null || cost > p.walletBalance ? 'disabled' : ''}>${cost === null ? 'MAX' : money(cost)}</button></div>`;
    }).join('');
  }

  private skunkHtml(unlocked: boolean): string {
    if (!unlocked) return '<p class="caution">Skunkworks opens when any core track reaches level 3.</p>';
    const p = this.career.profile;
    const slot = (kind: 'blade' | 'aux') => {
      const equipped = kind === 'blade' ? p.attachments.equippedBladeSlot : p.attachments.equippedAuxSlot;
      const icon = equipped ? parts[equipped] : kind === 'blade' ? 'blade' : 'hydraulic';
      return `<span class="instrument-label">${glyph(icon)}${equipped ? ATTACHMENTS[equipped].name : kind==='blade' ? 'Blade slot' : 'Aux slot'}
        <kbd>${kind==='blade'?'Q':'Shift'}</kbd></span>`;
    };
    const rows = ATTACHMENT_IDS.map(id => {
      const spec = ATTACHMENTS[id];
      const owned = p.attachments.unlockedTiers[id] ?? 0;
      const equipped = p.attachments.equippedBladeSlot === id || p.attachments.equippedAuxSlot === id;
      const nextCost = owned < 3 ? attachmentCost(id, (owned + 1) as AttachmentTier) : null;
      const equip = owned ? `<button type="button" data-equip="${equipped ? 'none' : id}" data-slot="${spec.slot}">${equipped ? 'Unequip' : 'Equip'}</button>` : '';
      return `<div class="shop-row"><div class="shop-row-main"><strong>${spec.name}</strong><span class="shop-level" data-tier="${owned || ''}">${owned ? TIER[owned] : 'Mk I'}${equipped ? ' · EQUIPPED' : ''}</span>
        ${equipment(id,owned)}<span class="fine-print">${spec.blurb}</span>
        <span class="shop-trigger">${glyph(parts[id])}<span>${equipped ? 'Tap to fire' : spec.slot==='blade' ? 'Blade slot' : 'Aux slot'}</span><kbd>${spec.slot==='blade'?'Q':'Shift'}</kbd></span></div><div class="shop-row-actions">${equip}
        <button type="button" data-price="${nextCost}" data-buy-attachment="${id}" ${nextCost === null || nextCost > p.walletBalance ? 'disabled' : ''}>${nextCost === null ? 'MK III' : `${TIER[owned + 1]} ${money(nextCost)}`}</button></div></div>`;
    }).join('');
    return `<div class="shop-slots">${slot('blade')}${slot('aux')}</div>${rows}`;
  }

  private prestigeHtml(): string {
    const p = this.career.profile;
    const liveries = Object.entries(LIVERY_NAMES).map(([id, name]) => {
      const item = PRESTIGE.find(x => x.id === id);
      const owned = p.cosmetics.unlockedIds.includes(id);
      const active = p.cosmetics.activeLiveryId === id;
      const action = owned
        ? `<button type="button" data-livery="${id}" ${active ? 'disabled' : ''}>${active ? 'Painted' : 'Paint'}</button>`
        : `<button type="button" data-price="${item!.cost}" data-buy-prestige="${id}" ${item!.cost > p.walletBalance ? 'disabled' : ''}>${money(item!.cost)}</button>`;
      return `<div class="shop-row" data-preview="${id}"><div class="shop-row-main"><strong>${name}</strong><span class="fine-print">${item?.blurb ?? 'Factory paint.'}</span></div><div class="shop-row-actions">${action}</div></div>`;
    }).join('');
    const trim = SLOTS.map(slot => {
      const rows = PRESTIGE.filter(item => item.kind === slot).map(item => {
        const owned = p.cosmetics.unlockedIds.includes(item.id);
        const active = slot + ':' + p.cosmetics.outfit?.[slot] === item.id;
        const action = owned
          ? `<button type="button" data-trim="${item.id}">${active ? 'Remove' : 'Wear'}</button>`
          : `<button type="button" data-price="${item.cost}" data-buy-prestige="${item.id}" ${item.cost > p.walletBalance ? 'disabled' : ''}>${money(item.cost)}</button>`;
        return `<div class="shop-row" data-preview="${item.id}"><div class="shop-row-main"><strong>${item.name}${active ? ' · EQUIPPED' : ''}</strong><span class="fine-print">${item.blurb}</span></div><div class="shop-row-actions">${action}</div></div>`;
      }).join('');
      return `<h3 class="instrument-label">${slot.toUpperCase()}</h3>${rows}`;
    }).join('');
    const yard = PRESTIGE.filter(x => x.kind === 'yard').map(item => {
      const owned = p.cosmetics.yardTier >= item.yardTier!;
      const next = item.yardTier === p.cosmetics.yardTier + 1;
      return `<div class="shop-row" data-preview="${item.id}"><div class="shop-row-main"><strong>${item.name}</strong><span class="fine-print">${item.blurb} ${owned ? '' : 'Ready next visit.'}</span></div>
        <button type="button" data-price="${item.cost}" data-buy-prestige="${item.id}" ${owned || !next || item.cost > p.walletBalance ? 'disabled' : ''}>${owned ? 'Built' : money(item.cost)}</button></div>`;
    }).join('');
    return `${liveries}${trim}<h3 class="instrument-label">PROVING GROUND</h3>${yard}<p class="fine-print">Range upgrades appear the next time you roll into the yard.</p>`;
  }
}
