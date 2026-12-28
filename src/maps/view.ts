import '../render/farms/install';
import '../render/installCityArt';
import { Application } from 'pixi.js';
import { WorldRenderer } from '../render/WorldRenderer';
import { ParticlePool } from '../fx/particles';
import { SIM_DT, SIM_MAX_STEPS, SIM_STEP_BUDGET_MS } from '../game/constants';
import { advanceSimulation } from '../game/fixedStep';
import { rigReadout } from '../vehicle/attachments';
import { worldToScreen, worldBoundsToScreen, screenToWorld } from '../world/iso';
import { heightAt, pickTerrain } from '../world/elevation';
import type { Scene } from './compile';
import { makeRun } from './run';
import type { Catalog } from './layout';
import { centre, type MapFile, type Point } from './document';
import './play.css';

export class MapView {
  readonly renderer = new WorldRenderer();
  readonly particles = new ParticlePool();
  readonly overlay = document.createElement('canvas');
  readonly pen = this.overlay.getContext('2d')!;
  scene!: Scene;
  camera = { x: 0, y: 0, zoom: 1 };
  decorate?: () => void;
  private tween = 0;
  private playing = false;
  constructor(
    readonly app: Application,
    readonly host: HTMLElement,
  ) {
    this.renderer.isolatedPreview = true;
    app.stage.addChild(this.renderer.root, this.renderer.hudOverlay);
    this.overlay.tabIndex = 0;
    this.overlay.setAttribute('aria-label', 'Town map');
    host.append(app.canvas, this.overlay);
    new ResizeObserver(() => {
      if (host.clientWidth && this.scene && !this.playing) this.draw();
    }).observe(host);
  }
  static async boot(host: HTMLElement) {
    const app = new Application();
    await app.init({
      width: 640,
      height: 480,
      resolution: 1,
      antialias: false,
      autoStart: false,
      background: 0x283934,
      preference: 'webgl',
      preserveDrawingBuffer: true,
    });
    return new MapView(app, host);
  }
  get width() {
    return this.host.clientWidth;
  }
  get height() {
    return this.host.clientHeight;
  }
  setScene(scene: Scene) {
    this.scene = scene;
    this.renderer.invalidate();
  }
  fit() {
    this.cancelTween();
    const { town: t } = this.scene;
    const box = worldBoundsToScreen(0, 0, t.maxX, t.maxY, 0, 3);
    for (const b of t.buildings) box.minY = Math.min(box.minY, worldToScreen(b.x, b.y, b.floors * 2.35 + b.elev + 2).y);
    this.camera = {
      x: (box.minX + box.maxX) / 2,
      y: (box.minY + box.maxY) / 2,
      zoom: Math.max(
        0.035,
        Math.min((this.width - 38) / (box.maxX - box.minX), (this.height - 125) / (box.maxY - box.minY)),
      ),
    };
    this.draw();
  }
  screen(p: Point, z = this.altitude(p)) {
    return this.project(worldToScreen(p.x, p.y, z));
  }
  project(p: Point) {
    return {
      x: (p.x - this.camera.x) * this.camera.zoom + this.width / 2,
      y: (p.y - this.camera.y) * this.camera.zoom + this.height / 2,
    };
  }
  altitude(p: Point) {
    return heightAt(this.scene.town.terrain, p.x, p.y);
  }
  unproject(p: Point) {
    return {
      x: this.camera.x + (p.x - this.width / 2) / this.camera.zoom,
      y: this.camera.y + (p.y - this.height / 2) / this.camera.zoom,
    };
  }
  ground(p: Point) {
    const { x, y } = this.unproject(p);
    return pickTerrain(this.scene.town.network.grade!, x, y) ?? screenToWorld(x, y);
  }
  zoomAt(p: Point, scale: number) {
    this.cancelTween();
    const a = this.unproject(p);
    this.camera.zoom = Math.max(0.035, Math.min(5, this.camera.zoom * scale));
    const b = this.unproject(p);
    this.camera.x += a.x - b.x;
    this.camera.y += a.y - b.y;
    this.draw();
  }
  cancelTween() {
    cancelAnimationFrame(this.tween);
  }
  focus(p: Point, offset = 0) {
    this.cancelTween();
    const to = worldToScreen(p.x, p.y, this.altitude(p)),
      start = { ...this.camera },
      time = performance.now();
    const zoom = Math.max(start.zoom, Math.min(1.6, this.width / 680));
    const next = (now: number) => {
      const u = Math.min(1, (now - time) / 300),
        f = 1 - (1 - u) ** 3;
      this.camera = {
        x: start.x + (to.x - start.x + offset / zoom) * f,
        y: start.y + (to.y - start.y - 45) * f,
        zoom: start.zoom + (zoom - start.zoom) * f,
      };
      this.draw();
      if (u < 1) this.tween = requestAnimationFrame(next);
    };
    this.tween = requestAnimationFrame(next);
  }
  draw(dt = 10, particles = this.particles) {
    const { width: w, height: h, app, renderer: r, scene, overlay, camera: c } = this;
    if (!w || !h) return;
    if (overlay.width !== w || overlay.height !== h || app.renderer.width !== w || app.renderer.height !== h) {
      overlay.width = w;
      overlay.height = h;
      app.renderer.resize(w, h);
    }
    r.zoom = c.zoom;
    r.camX = c.x * c.zoom;
    r.camY = c.y * c.zoom;
    r.layout(w, h, 0, 0);
    r.draw(scene.town, scene.dozer, particles, [], dt, this.playing);
    app.render();
    this.redrawOverlay();
  }
  redrawOverlay() {
    this.pen.clearRect(0, 0, this.width, this.height);
    if (!this.playing) this.decorate?.();
    const ctx = this.pen;
    for (const id of this.scene.missing) {
      const b = this.scene.buildings.get(id)!;
      if (b.fullyDown || !b.cells.some((c) => c.state !== 'gone')) continue;
      const o = this.scene.layout.objects[id];
      const p = this.screen(centre(o), b.elev + 2.4);
      const top = [o, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.d }, { x: o.x, y: o.y + o.d }].map((q) =>
        this.screen(q, b.elev + 2.4),
      );
      ctx.save();
      ctx.beginPath();
      for (const point of top) ctx.lineTo(point.x, point.y);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = '#182321';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffb62d';
      for (let x = top[3].x - 80; x < top[1].x + 80; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, top[0].y);
        ctx.lineTo(x + top[2].y - top[0].y, top[2].y);
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      const w = ctx.measureText(b.name).width + 12;
      ctx.fillStyle = '#161c1d';
      ctx.fillRect(-w / 2, -13, w, 26);
      ctx.fillStyle = '#ffca50';
      for (let i = 0; i < w - 5; i += 10) {
        ctx.fillRect(i - w / 2, -13, 6, 4);
        ctx.fillRect(i - w / 2, 9, 6, 4);
      }
      ctx.fillText(b.name, 0, 4);
      ctx.restore();
    }
  }
  private goals(run: ReturnType<typeof makeRun>) {
    const ctx = this.pen;
    for (const [id, p] of Object.entries(run.doc.pins)) {
      if (!p.target || run.triggered.has(id) || !['demolish', 'protect'].includes(p.kind)) continue;
      const o = run.scene.layout.objects[p.target],
        b = run.scene.buildings.get(p.target);
      if (!o || !b) continue;
      const at = this.screen(centre(o), b.elev + b.floors * 2.35 + 2);
      const x = Math.min(this.width - 26, Math.max(at.x, 26)),
        y = Math.min(this.height - 90, Math.max(99, at.y - 13));
      const protect = p.kind === 'protect';
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = protect ? '#9fe5c0' : '#ff8457';
      ctx.strokeStyle = '#122722';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#122722';
      ctx.font = 'bold 20px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(protect ? '◆' : '◎', 0, 0);
      if (x !== at.x || y !== at.y - 13) {
        ctx.rotate(Math.atan2(at.y - 13 - y, at.x - x));
        ctx.beginPath();
        ctx.moveTo(16, -6);
        ctx.lineTo(23, 0);
        ctx.lineTo(16, 6);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  play(doc: MapFile, catalog: Catalog, exit: () => void) {
    this.cancelTween();
    const saved = { scene: this.scene, camera: { ...this.camera }, debug: { ...this.renderer.debug } };
    let run = makeRun(doc, catalog);
    this.playing = true;
    this.renderer.isolatedPreview = false;
    Object.assign(this.renderer.debug, { roofs: true, reveal: false, maxFloor: 99, vehicles: true });
    const hud = document.createElement('div');
    hud.className = 'map-game';
    hud.innerHTML =
      '<div class="run-strip"><button data-stop>■ Stop</button><strong></strong><button data-restart>Restart</button></div><output></output><div class="run-controls"></div><div class="run-tip">WASD / Arrows · Space blade · Q charge · Shift turbo</div>';
    this.host.append(hud);
    let frame = 0,
      prev = performance.now(),
      acc = 0;
    let detach = run.input.attach();
    const reset = () => {
      this.setScene(run.scene);
      const d = run.scene.dozer;
      this.camera = { ...worldToScreen(d.x, d.y), zoom: Math.min(1.7, Math.max(0.7, this.width / 720)) };
      this.overlay.focus();
    };
    reset();
    const finish = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      detach();
      run.input.reset();
      hud.remove();
      this.playing = false;
      this.renderer.isolatedPreview = true;
      Object.assign(this.renderer.debug, saved.debug);
      this.camera = saved.camera;
      if (saved.scene) this.setScene(saved.scene);
      exit();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    hud.querySelector<HTMLButtonElement>('[data-stop]')!.onclick = finish;
    hud.querySelector<HTMLButtonElement>('[data-restart]')!.onclick = () => {
      cancelAnimationFrame(frame);
      detach();
      run = makeRun(doc, catalog);
      detach = run.input.attach();
      acc = 0;
      prev = performance.now();
      reset();
      frame = requestAnimationFrame(tick);
    };
    for (const [label, key] of [
      ['←', 'a'],
      ['↑', 'w'],
      ['↓', 's'],
      ['→', 'd'],
      ['Blade', ' '],
      ['Charge', 'q'],
      ['Turbo', 'Shift'],
    ]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onpointerdown = (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        run.input.down.add(key);
        run.input.pressed.add(key);
      };
      b.onlostpointercapture = () => run.input.down.delete(key);
      hud.querySelector('.run-controls')!.append(b);
    }
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - prev) / 1000));
      prev = now;
      const { scene, particles, status, rig } = run;
      acc = advanceSimulation(acc + dt, SIM_DT, SIM_MAX_STEPS, () => !status.result, run.step, SIM_STEP_BUDGET_MS).acc;
      const d = scene.dozer,
        at = worldToScreen(d.x + Math.cos(d.heading) * 2, d.y + Math.sin(d.heading) * 2, d.elev);
      const f = 1 - Math.exp(-dt * 6);
      this.camera.x += (at.x - this.camera.x) * f;
      this.camera.y += (at.y - this.camera.y) * f;
      this.draw(dt, particles);
      this.goals(run);
      const clock =
        doc.rules.mode === 'challenge'
          ? Math.max(0, Math.ceil(doc.rules.seconds - status.ticks * SIM_DT)) + 's'
          : 'Sandbox';
      const gear = rigReadout(rig);
      hud.querySelector('strong')!.textContent = [
        clock,
        '$' + Math.round(status.cash) + (doc.rules.cash ? ' / $' + doc.rules.cash : ''),
        status.targets ? status.done + '/' + status.targets + ' targets' : '',
        'Q ' + gear.blade?.status,
        'Turbo ' + gear.aux?.status,
      ]
        .filter(Boolean)
        .join('   ·   ');
      hud.querySelector('output')!.textContent = status.result || status.notice;
      if (!status.result) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return finish;
  }
}
