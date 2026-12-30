import type { ShopCue } from '../audio/synth';
import './garage.css';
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
  coreTrackStat,
  equip,
  setLivery, toggleTrim,
  type PurchaseResult,
} from '../game/careerShop';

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

  constructor(host: HTMLElement, private readonly career: CareerStore, private readonly actions: HeavyShopActions) {
    this.root.className = 'overlay heavy-shop';
    this.root.setAttribute('role', 'dialog');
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
    this.root.hidden = false;
    this.root.style.display = 'flex';
    this.render();
    this.root.querySelector<HTMLButtonElement>('[data-part][aria-pressed=true], [data-shop-tab][aria-pressed=true]')?.focus();
  }

  hide(): void {
    this.root.hidden = true;
    this.root.style.display = '';
  }

  /** A two-second turntable using the real painter, with no changes to the save or live rig. */
  private preview(id: string, rotate = false, equippedOnly = false): void {
    const renderer = this.actions.previewRenderer;
    const item = PRESTIGE.find(p => p.id === id);
    if (!renderer) return;
    const slot = item?.kind;
    const {livery, outfit, blade, aux, bladeWidthMul} = this.career.loadout();
    const core = this.root.querySelector<HTMLElement>('[data-buy-core]')?.dataset.buyCore;
    const attachment = equippedOnly ? undefined : this.root.querySelector<HTMLElement>('[data-buy-attachment]')?.dataset.buyAttachment;
    const levels = this.career.profile.coreUpgrades;
    const width = bladeWidthMul + (core === 'hydraulics' && levels.hydraulics < CORE_MAX_LEVEL ? .04 : 0);
    const d = createDozer(0,0,0);
    d.look = !slot || slot === 'yard' ? {livery, wear:0, outfit} : slot === 'livery' ? { livery:id, wear:0, outfit } :
      { livery, wear:0, outfit: { ...outfit, [slot]: id.split(':')[1] } };
    d.look.paint = playerPaint(d.look.livery);
    d.look.blade = attachment === 'explosive_blade' || blade ? 'ready' : undefined;
    d.look.aux = attachment === 'jato_thrusters' || attachment === 'seismic_ripper' || attachment === 'wrecking_harpoon' ? attachment : aux?.id;
    d.look.plates = core === 'armor' || levels.armor ? 4 : undefined;
    d.look.reinforced = levels.armor + Number(core === 'armor') >= 5;
    this.root.querySelector('.shop-sample')?.remove();
    const sample = document.createElement('div');
    sample.className = 'shop-sample';
    this.root.querySelector('.turntable')!.prepend(sample);
    const still = !rotate || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bay = sample.parentElement!;
    bay.classList.toggle('rotating', !still);
    const paint = (i: number) => {
      if (!sample.isConnected || this.root.hidden) return;
      if (i === 10) d.lastImpact = .4;
      for (let tick=0; tick<5; tick++) stepDozer(d,{ throttle:0, steer:0, blade:i>=8 && i<17 },1/60);
      d.heading = .18 + (still ? 0 : i * Math.PI / 12);
      const g = new Graphics();
      try {
        drawDozer(g,d,false,width);
        const image = renderer.extract.canvas({target:g, frame:new Rectangle(-65,-60,130,100), resolution:3});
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
    this.render();
    if (removing) this.preview('', false, true);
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
    const focus = (document.activeElement as HTMLElement | null)?.dataset;
    const focusKey = focus ? Object.entries(focus).map(([k, v]) => `${k}=${v}`).join(';') : '';
    const oldScroll = this.root.querySelector('.parts-list')?.scrollTop ?? 0;
    const catalog = document.createElement('div');
    catalog.innerHTML = this.tab === 'skunkworks' ? this.skunkHtml(unlocked) :
      this.tab === 'prestige' ? this.prestigeHtml() : this.coreHtml();
    const rows = [...catalog.querySelectorAll<HTMLElement>('.shop-row')];
    const row = rows[this.selected];
    const preview = row?.dataset.preview ?? '';
    const parts = rows.map((part, index) => {
      const name = part.querySelector('strong')!.innerHTML;
      return `<button type="button" data-part="${index}" aria-pressed="${this.selected === index}">${name}</button>`;
    }).join('');
    const buy = row?.querySelector<HTMLButtonElement>('[data-buy-core],[data-buy-attachment],[data-buy-prestige]');
    if (buy) {
      const amount = Number(buy.dataset.price);
      if (amount > p.walletBalance) buy.textContent = (p.walletBalance ? money(amount) + ' · ' : '') + money(amount - p.walletBalance) + ' short';
      else if (!buy.disabled) buy.textContent = 'Install · ' + buy.textContent;
    }
    this.root.innerHTML = `<div class="panel shop-panel">
      <header class="shop-head"><div><span class="instrument-label">HOME YARD</span><h2>Heavy Shop</h2></div>
        <div class="shop-wallet"><span class="instrument-label">BANKED</span><strong>${money(p.walletBalance)}</strong></div></header>
      <nav class="shop-tabs" aria-label="Departments">${tabs.map(([id, label]) => `<button type="button" aria-pressed="${this.tab === id}" class="${this.tab === id ? 'primary' : ''}" data-shop-tab="${id}">${label}</button>`).join('')}</nav>
      <div class="shop-body">
        <nav class="parts-list" aria-label="Parts">${parts || 'Skunkworks'}</nav>
        <div class="turntable"><button type="button" data-spin="${preview}">↻ Rotate</button></div>
        <section class="part-detail">${catalog.querySelector('.shop-slots')?.outerHTML ?? ''}
          ${row?.outerHTML ?? catalog.innerHTML}
          <p class="shop-message" role="status">${this.message}</p>
        </section>
      </div>
      <footer class="shop-foot"><button type="button" data-test-drive>Test Drive</button>
        <button type="button" class="primary" data-shop-close>Roll Out →</button></footer>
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
      const pips = Array.from({ length: CORE_MAX_LEVEL }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('');
      const next = cost === null ? '<em>MAXED</em>' : `<b>After upgrade</b>${coreTrackStat(track, level + 1)}`;
      return `<div class="shop-row"><div class="shop-row-main"><strong>${CORE_TRACK_NAMES[track]}</strong><span class="shop-level">LVL ${level}/${CORE_MAX_LEVEL}</span>
        <div class="shop-pips" aria-hidden="true">${pips}</div><span class="fine-print"><b>Current</b>${coreTrackStat(track, level)} ${next}</span></div>
        <button type="button" data-price="${cost}" data-buy-core="${track}" ${cost === null || cost > p.walletBalance ? 'disabled' : ''}>${cost === null ? 'MAX' : money(cost)}</button></div>`;
    }).join('');
  }

  private skunkHtml(unlocked: boolean): string {
    if (!unlocked) return '<p class="caution">Skunkworks opens when any core track reaches level 3.</p>';
    const p = this.career.profile;
    const slot = (kind: 'blade' | 'aux') => {
      const equipped = kind === 'blade' ? p.attachments.equippedBladeSlot : p.attachments.equippedAuxSlot;
      return `<span class="instrument-label">${kind === 'blade' ? 'BLADE SLOT (Q)' : 'AUX SLOT (SHIFT)'}: ${equipped ? ATTACHMENTS[equipped].name : 'EMPTY'}</span>`;
    };
    const rows = ATTACHMENT_IDS.map(id => {
      const spec = ATTACHMENTS[id];
      const owned = p.attachments.unlockedTiers[id] ?? 0;
      const equipped = p.attachments.equippedBladeSlot === id || p.attachments.equippedAuxSlot === id;
      const nextCost = owned < 3 ? attachmentCost(id, (owned + 1) as AttachmentTier) : null;
      const equip = owned ? `<button type="button" data-equip="${equipped ? 'none' : id}" data-slot="${spec.slot}">${equipped ? 'Unequip' : 'Equip'}</button>` : '';
      return `<div class="shop-row"><div class="shop-row-main"><strong>${spec.name}</strong><span class="shop-level">${TIER[owned]}${equipped ? ' · EQUIPPED' : ''}</span>
        <span class="fine-print">${spec.blurb}</span></div><div class="shop-row-actions">${equip}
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
      return `<div class="shop-row"><div class="shop-row-main"><strong>${item.name}</strong><span class="fine-print">${item.blurb}</span></div>
        <button type="button" data-price="${item.cost}" data-buy-prestige="${item.id}" ${owned || !next || item.cost > p.walletBalance ? 'disabled' : ''}>${owned ? 'Built' : money(item.cost)}</button></div>`;
    }).join('');
    return `${liveries}${trim}<h3 class="instrument-label">PROVING GROUND</h3>${yard}<p class="fine-print">Range upgrades appear the next time you roll into the yard.</p>`;
  }
}
