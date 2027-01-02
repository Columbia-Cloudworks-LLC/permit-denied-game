// The debris broad phase is rebuilt several times per step. Its only edit
// is a full rebuild, and every body is inserted once. Index links replace
// arrays per bucket and a generation stamp replaces a Set per query.
// Preserve row-major cell order and original insertion order within cells.
function grow(a: Uint32Array) {
  const next = new Uint32Array(a.length * 2);
  next.set(a);
  return next;
}

export class BodyGrid<T> {
  private keys = new Float64Array(1024);
  private heads = new Uint32Array(1024);
  private tails = new Uint32Array(1024);
  private used = 0;
  private next = new Uint32Array(2048);
  private member = new Uint32Array(2048);
  private links = 0;
  private seen = new Uint32Array(256);
  private serial = 0;
  private list: (T | undefined)[] = [];
  private count = 0;
  hits = new Uint32Array(256);

  constructor(private readonly size: number) {}

  clear() {
    this.list.fill(undefined,0,this.count);
    this.heads.fill(0);
    this.links = this.used = this.count = 0;
  }

  private slot(key: number) {
    const mask = this.keys.length - 1;
    // Fold both axes before probing, including negative survey coordinates.
    const x = Math.floor(key / 1048576);
    let slot = (Math.imul(x, 73856093) ^ Math.imul(key, 19349663)) & mask;
    while (this.heads[slot] && this.keys[slot] !== key) slot = (slot+1) & mask;
    return slot;
  }

  private expand() {
    const keys = this.keys, heads = this.heads, tails = this.tails;
    this.keys = new Float64Array(keys.length * 2);
    this.heads = new Uint32Array(this.keys.length);
    this.tails = new Uint32Array(this.keys.length);
    for (let i=0; i<keys.length; i++) if (heads[i]) {
      const slot = this.slot(keys[i]);
      this.keys[slot] = keys[i]; this.heads[slot] = heads[i]; this.tails[slot] = tails[i];
    }
  }

  insert(x: number, y: number, w: number, d: number, item: T) {
    const x0 = Math.floor(x/this.size), x1 = Math.floor((x+w)/this.size);
    const y0 = Math.floor(y/this.size), y1 = Math.floor((y+d)/this.size);
    this.insertCells(x0,x1,y0,y1,item);
  }

  // Read the square directly from numeric storage. Passing integer
  // slots avoids allocating four boxed coordinates per insert/scan.
  insertSquare(item:T, center:{x:number; y:number}, extents:Float64Array, slot:number) {
    const x = center.x, y = center.y, extent = extents[slot];
    const l = x - extent, t = y - extent, size = this.size;
    this.insertCells(Math.floor(l/size),Math.floor((l+2*extent)/size),
      Math.floor(t/size),Math.floor((t+2*extent)/size),item);
  }

  private insertCells(x0:number,x1:number,y0:number,y1:number,item:T) {
    const id = this.count++;
    this.list[id] = item;
    if (id === this.seen.length) {
      this.seen = grow(this.seen);
      this.hits = new Uint32Array(this.seen.length);
    }
    for (let j=y0; j<=y1; j++) for (let i=x0; i<=x1; i++) {
      if (this.used*2 >= this.keys.length) this.expand();
      const key = (i+524288)*1048576+(j+524288);
      const slot = this.slot(key);
      const link = ++this.links; // Zero is the end of a chain.
      if (link === this.next.length) {
        this.next = grow(this.next);
        this.member = grow(this.member);
      }
      if (this.heads[slot]) this.next[this.tails[slot]] = link;
      else {
        this.used++;
        this.keys[slot] = key;
        this.heads[slot] = link;
      }
      this.tails[slot] = link;
      this.member[link] = id;
      this.next[link] = 0;
    }
  }

  // hits[0..count) borrows this grid's storage until the next query.
  scan(x: number, y: number, w: number, d: number) {
    if (this.serial === 0xffffffff) { this.serial = 0; this.seen.fill(0); }
    const stamp = ++this.serial;
    const x0 = Math.floor(x/this.size), x1 = Math.floor((x+w)/this.size);
    const y0 = Math.floor(y/this.size), y1 = Math.floor((y+d)/this.size);
    return this.scanCells(x0,x1,y0,y1,stamp);
  }

  private scanCells(x0:number,x1:number,y0:number,y1:number,stamp:number) {
    let count = 0;
    for (let j=y0; j<=y1; j++) for (let i=x0; i<=x1; i++) {
      const slot = this.slot((i+524288)*1048576+(j+524288));
      for (let link=this.heads[slot]; link; link=this.next[link]) {
        const id = this.member[link];
        if (this.seen[id] === stamp) continue;
        this.seen[id] = stamp;
        this.hits[count++] = id;
      }
    }
    return count;
  }

  // Valid only for the most recent scan. No temporary result array.
  hit(i: number) { return this.list[this.hits[i]]!; }

  query(x: number, y: number, w: number, d: number, out: T[]) {
    const n = this.scan(x,y,w,d);
    for (let i=0; i<n; i++) out[i] = this.list[this.hits[i]]!;
    out.length = n;
    return out;
  }
}
