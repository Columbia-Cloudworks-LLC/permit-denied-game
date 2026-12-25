import { Container, Graphics } from 'pixi.js';

export interface CachedDraw {
  vehicle?: import('../vehicle/types').VehicleState;
  key?: string;
  version?: string | number;
  /** Screen-space shift applied without repainting, for geometry that only translates. */
  offsetX?: number;
  offsetY?: number;
  alpha?: number;
  /** Opt in only for immutable, fully versioned geometry. */
  retain?: boolean;
  run: (g: Graphics) => void;
}

interface Entry {
  graphic: Graphics;
  version?: string | number;
  frame: number;
  retain?: boolean;
}

/** Live entries are the display list. A separate, bounded queue owns recently
 * visible static paint (including the alternate LOD) without submitting it. */
export class DrawCache {
  readonly root = new Container();
  private entries = new Map<string, Entry>();
  private readonly spare = new Map<string, Entry>();
  private instructions = 0;
  restored = 0;
  get retained(): number { return this.spare.size; }
  get retainedPaint(): number { return this.instructions; }

  constructor(private readonly limit = 0, private readonly paintLimit = 0,
    private readonly lifetime = 180, private readonly staticBatchLimit = Infinity) {
    this.root.once('destroyed', () => this.trim(true));
  }
  private frame = 0;
  private readonly order: Graphics[] = [];
  rebuilt = 0;
  get size(): number { return this.entries.size; }
  keys(): string[] { return [...this.entries.keys()].sort(); }
  draw(commands: readonly CachedDraw[]): void {
    this.rebuilt = this.restored = 0;
    const frame = ++this.frame;
    const order = this.order;
    order.length = commands.length;
    let live = 0;
    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i]!;
      const entry = this.entryFor(cmd.key ?? `dynamic:${i}`, cmd);
      if (entry.frame !== frame) live++;
      entry.frame = frame;
      entry.retain = cmd.retain;
      if (cmd.version === undefined || entry.version !== cmd.version) {
        entry.graphic.clear(); cmd.run(entry.graphic);
        // Repacking a retained facade into the shared vertex stream every
        // time a car changes depth costs more than a separate static draw.
        // Only opt in large stable panels. Leave all moving paint on auto.
        const context = entry.graphic.context;
        context.batchMode = cmd.retain && context.instructions.length > this.staticBatchLimit ? 'no-batch' : 'auto';
        entry.version = cmd.version;
        this.rebuilt++;
      }
      entry.graphic.position.set(cmd.offsetX ?? 0, cmd.offsetY ?? 0);
      entry.graphic.alpha = cmd.alpha ?? 1;
      order[i] = entry.graphic;
    }
    // Entries not stamped this frame left the view; sweep only when there are any.
    if (this.entries.size > live) this.sweep(frame);
    this.reparent(order);
    this.trim();
  }
  private entryFor(key: string, cmd: CachedDraw): Entry {
    let entry = this.entries.get(key);
    if (entry && entry.version === cmd.version) return entry;
    if (entry && entry.frame !== this.frame && entry.retain && this.limit) {
      this.release(key, entry);
      entry = undefined;
    }
    if (this.spare.size && cmd.retain && entry?.frame !== this.frame && cmd.version !== undefined) {
      const id = key + "\0" + typeof cmd.version + cmd.version;
      const hit = this.spare.get(id);
      if (hit) {
        entry?.graphic.destroy({ context: true });
        entry = hit;
        this.spare.delete(id);
        this.instructions -= entry.graphic.context.instructions.length;
        this.restored++;
      }
    }
    if (!entry) {
      const graphic = new Graphics();
      graphic.label = key;
      entry = { graphic, frame: 0 };
    }
    this.entries.set(key, entry);
    return entry;
  }
  private release(key: string, entry: Entry): void {
    const { graphic, version } = entry;
    if (!this.limit || !entry.retain || version === undefined || graphic.context.instructions.length > this.paintLimit) {
      graphic.destroy({ context: true });
      return;
    }
    const id = key + "\0" + typeof version + version;
    graphic.removeFromParent();
    entry.frame = this.frame;
    this.spare.set(id, entry);
    this.instructions += graphic.context.instructions.length;
  }
  private trim(all = false): void {
    for (const [id, entry] of this.spare) {
      if (!all && this.spare.size <= this.limit && this.instructions <= this.paintLimit &&
          this.frame - entry.frame < this.lifetime) break;
      this.spare.delete(id);
      this.instructions -= entry.graphic.context.instructions.length;
      entry.graphic.destroy({ context: true });
    }
  }
  private sweep(frame: number): void {
    for (const [key, entry] of this.entries) if (entry.frame !== frame) {
      this.release(key, entry);
      this.entries.delete(key);
    }
  }
  /**
   * Re-parenting every child with addChild is an indexOf + splice each (O(n^2));
   * keep the matching prefix and rebuild only the tail that changed.
   */
  private reparent(order: readonly Graphics[]): void {
    const children = this.root.children;
    let same = 0;
    while (same < order.length && children[same] === order[same]) same++;
    if (same === order.length && children.length === order.length) return;
    if (same < children.length) this.root.removeChildren(same);
    for (let i = same; i < order.length; i++) this.root.addChild(order[i]!);
  }
  clear(): void {
    for (const entry of this.entries.values()) entry.graphic.destroy({ context: true });
    this.entries.clear();
    this.trim(true);
    this.order.length = 0;
  }
}
