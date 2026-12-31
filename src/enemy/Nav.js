// Grid pathfinding (A*) so the creature can walk around walls and through doorways.
const CELL = 0.35;
const MIN_X = -30;
const MIN_Z = -44;
const COLS = Math.ceil(60 / CELL);
const ROWS = Math.ceil(84 / CELL);
const PAD = 0.3;

export class Nav {
  constructor(colliders, doors) {
    this.doors = doors;
    this.walls = new Uint8Array(COLS * ROWS);
    // Store the owning collider ID as well as occupancy. Acoustic loss is applied
    // once per wall, not once per grid cell crossed through the same wall.
    this.wallAt = new Int16Array(COLS * ROWS).fill(-1);
    this.doorAt = new Int8Array(COLS * ROWS).fill(-1);
    // The gate is the only solid collider that switches off during play.
    this.gate = colliders.find((c) => !c.door && c.minZ < -18 && c.maxZ > -18 && c.minX < 0 && c.maxX > 0);
    let wallId = 0;
    for (const c of colliders) {
      if (!c.door && c !== this.gate) {
        const id = wallId++;
        this.paint(c, (i) => { this.walls[i] = 1; this.wallAt[i] = id; });
      }
    }
    doors.forEach((d, n) => this.paint(d.collider, (i) => (this.doorAt[i] = n)));
    this.gateCells = new Set();
    this.paint(this.gate, (i) => this.gateCells.add(i));
  }

  paint(c, fn) {
    for (let r = 0; r < ROWS; r++) {
      const z = MIN_Z + (r + 0.5) * CELL;
      if (z < c.minZ - PAD || z > c.maxZ + PAD) continue;
      for (let k = 0; k < COLS; k++) {
        const x = MIN_X + (k + 0.5) * CELL;
        if (x >= c.minX - PAD && x <= c.maxX + PAD) fn(r * COLS + k);
      }
    }
  }

  blocked(i) {
    return this.walls[i] === 1 || (!this.gate.off && this.gateCells.has(i));
  }

  cell(x, z) {
    const k = Math.max(0, Math.min(COLS - 1, Math.floor((x - MIN_X) / CELL)));
    const r = Math.max(0, Math.min(ROWS - 1, Math.floor((z - MIN_Z) / CELL)));
    return r * COLS + k;
  }

  point(i) {
    return { x: MIN_X + ((i % COLS) + 0.5) * CELL, z: MIN_Z + (Math.floor(i / COLS) + 0.5) * CELL };
  }

  nearestFree(i) {
    if (!this.blocked(i)) return i;
    for (let ring = 1; ring < 20; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dk = -ring; dk <= ring; dk++) {
          const j = i + dr * COLS + dk;
          if (j >= 0 && j < COLS * ROWS && !this.blocked(j)) return j;
        }
      }
    }
    return i;
  }

  clearLine(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
    for (let s = 0; s <= n; s++) {
      const i = this.cell(a.x + ((b.x - a.x) * s) / n, a.z + ((b.z - a.z) * s) / n);
      const doorIndex = this.doorAt[i];
      if (this.blocked(i) || (doorIndex >= 0 && !this.doors[doorIndex].open)) return false;
    }
    return true;
  }

  /** Approximate direct-path acoustic loss from walls, closed doors and the gate.
   * This is intentionally a gameplay model, not a full wave simulation.
   */
  soundTransmission(a, b) {
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(distance / 0.45));
    const seenWalls = new Set();
    const seenDoors = new Set();
    let gateCounted = false;
    let transmission = 1;
    for (let n = 1; n < steps; n++) {
      const t = n / steps;
      const i = this.cell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      const wallId = this.wallAt[i];
      if (wallId >= 0 && !seenWalls.has(wallId)) {
        seenWalls.add(wallId);
        transmission *= 0.62;
      }
      const doorIndex = this.doorAt[i];
      if (doorIndex >= 0 && !this.doors[doorIndex].open && !seenDoors.has(doorIndex)) {
        seenDoors.add(doorIndex);
        transmission *= 0.48;
      }
      if (this.gate && !this.gate.off && this.gateCells.has(i) && !gateCounted) {
        transmission *= 0.55;
        gateCounted = true;
      }
    }
    return Math.max(0.08, transmission);
  }

  path(fromX, fromZ, toX, toZ) {
    const start = this.nearestFree(this.cell(fromX, fromZ));
    const goal = this.nearestFree(this.cell(toX, toZ));
    const gk = goal % COLS;
    const gr = Math.floor(goal / COLS);
    const cost = new Float64Array(COLS * ROWS).fill(Infinity);
    const closed = new Uint8Array(COLS * ROWS);
    let best = start;
    let bestDist = Infinity;
    const from = new Int32Array(COLS * ROWS).fill(-1);
    const heap = [[0, start]];
    cost[start] = 0;

    const push = (item) => {
      let i = heap.push(item) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= item[0]) break;
        heap[i] = heap[p];
        i = p;
      }
      heap[i] = item;
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      return top;
    };

    while (heap.length) {
      const [, i] = pop();
      if (closed[i]) continue;
      closed[i] = 1;
      const k = i % COLS;
      const r = Math.floor(i / COLS);
      const left = Math.hypot(gk - k, gr - r);
      if (left < bestDist) {
        best = i;
        bestDist = left;
      }
      if (i === goal) break;
      for (const [dk, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nk = k + dk;
        const nr = r + dr;
        if (nk < 0 || nr < 0 || nk >= COLS || nr >= ROWS) continue;
        const j = nr * COLS + nk;
        if (this.blocked(j) || (dk && dr && (this.blocked(i + dk) || this.blocked(i + dr * COLS)))) continue;
        const door = this.doorAt[j];
        const next = cost[i] + (dk && dr ? 1.414 : 1) + (door >= 0 && !this.doors[door].open ? 6 : 0);
        if (next >= cost[j]) continue;
        cost[j] = next;
        from[j] = i;
        push([next + Math.hypot(gk - nk, gr - nr), j]);
      }
    }
    const raw = [];
    // If the goal is sealed off, go as close to it as possible.
    for (let i = best; i !== start && i >= 0; i = from[i]) raw.push(this.point(i));
    raw.reverse();
    // Straighten the zig-zag, but keep every step through a doorway.
    const out = [];
    let at = { x: fromX, z: fromZ };
    for (let i = 0; i < raw.length; i++) {
      if (i === raw.length - 1 || !this.clearLine(at, raw[i + 1])) {
        out.push(raw[i]);
        at = raw[i];
      }
    }
    return out;
  }
}
