// The bridges over the river: timber on piles, the wide ones for the roads, the narrow ones for the dirt tracks.
import RAPIER from "@dimforge/rapier3d-compat";
import type { Site } from "./details";
import { type Vec3, at, box, crag, cyl, rod } from "./geo";
import { type Bridge, BRIDGES, deckRise, groundHeight } from "./layout";

const PLANKS = ["#a9683f", "#c08456", "#9c6240", "#b98050", "#a8703f"];
const DARK = "#6f452e";
const RAIL = "#8f6244";
const STONE = ["#9b8577", "#8a7a74", "#a88f78"];

/** Where something stands on a bridge: across it, how high, along it */
type Spot = (off: number, y: number, along: number) => Vec3;

export function buildBridges(site: Site) {
  for (const b of BRIDGES) {
    const [sx, cx] = [Math.sin(b.turn), Math.cos(b.turn)];
    build(site, b, (off, y, along) => [b.x + sx * along + cx * off, y, b.z + cx * along - sx * off]);
  }
}

function build({ statics, fixed, random: r }: Site, b: Bridge, spot: Spot) {
  const end = b.length / 2;
  const top = (along: number) => deckRise(b, along);
  const slope = (along: number) => Math.atan((-8 * b.rise * along) / b.length ** 2);

  // What wheels and bumpers feel: short straight pieces that follow the hump
  const pieces = Math.ceil(b.length / 2.6);
  const slab = (from: number, to: number, a: number, c: number, low: number, high: number) => {
    const points = [from, to].flatMap((t) => [a, c].flatMap((off) => [low, high].map((y) => spot(off, top(t) + y, t)))).flat();
    fixed(RAPIER.ColliderDesc.convexHull(new Float32Array(points))!, 0, 0, 0);
  };
  for (let i = 0; i < pieces; i++) {
    const [from, to] = [(i / pieces - 0.5) * b.length, ((i + 1) / pieces - 0.5) * b.length];
    slab(from, to, -b.half, b.half, -0.35, 0);
    for (const s of [-1, 1]) slab(from, to, s * (b.half - 0.24), s * (b.half + 0.02), 0, 1);
  }

  // Planks from side to side, none quite like its neighbour
  const wide = b.road ? 0.36 : 0.29;
  const count = Math.round(b.length / (wide + 0.022));
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count - 0.5) * b.length;
    const [x, y, z] = spot((r() - 0.5) * 0.1, top(t) - 0.045 + (r() - 0.5) * 0.012, t);
    statics.add(box(b.half * 2 + 0.1 + r() * 0.16, 0.09, wide), PLANKS[Math.floor(r() * PLANKS.length)], at(x, y, z, b.turn + (r() - 0.5) * 0.008, 1, -slope(t)));
  }

  /** Beam along the bridge that bends with it */
  const beam = (off: number, y: number, w: number, h: number, hex: string, steps = pieces) => {
    for (let i = 0; i < steps; i++) {
      const [from, to] = [(i / steps - 0.5) * b.length, ((i + 1) / steps - 0.5) * b.length];
      const t = (from + to) / 2;
      const [x, , z] = spot(off, 0, t);
      statics.add(box(w, h, (to - from) / Math.cos(slope(t)) + 0.02), hex, at(x, (top(from) + top(to)) / 2 + y, z, b.turn, 1, -slope(t)));
    }
  };
  for (const off of b.road ? [-0.9, -0.32, 0.32, 0.9] : [-0.72, 0.72]) beam(off * b.half, -0.25, 0.2, 0.32, DARK);

  // Kerb, posts, two rails and a cross in every second field
  const fields = Math.max(4, Math.round((b.length - 0.8) / 2));
  const post = (i: number) => (i / fields - 0.5) * (b.length - 0.8);
  for (const s of [-1, 1]) {
    const off = s * (b.half - 0.1);
    beam(off - s * 0.1, 0.08, 0.16, 0.15, RAIL);
    beam(off, 0.98, 0.2, 0.09, PLANKS[1]);
    beam(off, 0.56, 0.07, 0.14, RAIL);
    for (let i = 0; i <= fields; i++) {
      const last = i === 0 || i === fields;
      const tall = last ? 1.3 : 1;
      const thick = last ? 0.26 : 0.15;
      const [x, y, z] = spot(off, top(post(i)) - 0.35, post(i));
      statics.add(box(thick, tall + 0.35, thick), last ? DARK : RAIL, at(x, y + (tall + 0.35) / 2, z, b.turn));
      if (last) statics.add(cyl(0.05, 0.24, 0.14, 4), RAIL, at(x, y + tall + 0.42, z, b.turn + Math.PI / 4));
      if (i === fields || i % 2) continue;
      for (const up of [0, 1]) statics.add(rod(spot(off, top(post(i)) + (up ? 0.92 : 0.14), post(i) + 0.05), spot(off, top(post(i + 1)) + (up ? 0.14 : 0.92), post(i + 1) - 0.05), 0.035, 5), RAIL);
    }
  }

  // Piles where there is water below, tied together with a cap and a cross
  const rows = Math.max(1, Math.round(b.length / 4.6));
  for (let i = 0; i < rows; i++) {
    const t = ((i + 0.5) / rows - 0.5) * (b.length - 3);
    const [mx, , mz] = spot(0, 0, t);
    if (groundHeight(mx, mz) > -0.5) continue;
    const head = top(t) - 0.42;
    statics.add(box(b.half * 2 - 0.2, 0.26, 0.28), DARK, at(mx, head, mz, b.turn));
    const offs = b.road ? [-0.86, 0, 0.86] : [-0.8, 0.8];
    offs.forEach((k, j) => {
      const [x, , z] = spot(k * b.half, 0, t);
      const foot = groundHeight(x, z) - 0.3;
      statics.add(cyl(0.16, 0.2, head - foot, 10), j % 2 ? "#5f3f2e" : "#5a3622", at(x, (head + foot) / 2, z, r() * 3));
      fixed(RAPIER.ColliderDesc.cylinder((head - foot) / 2, 0.2), x, (head + foot) / 2, z);
      if (j) for (const up of [0, 1]) statics.add(rod(spot(offs[j - 1] * b.half, up ? head - 0.1 : -1.1, t + 0.16), spot(k * b.half, up ? -1.1 : head - 0.1, t + 0.16), 0.05, 6), DARK);
    });
  }

  // Stones hold the banks where the deck comes down
  for (const e of [-1, 1]) for (const s of [-1, 1]) for (let k = 0; k < (b.road ? 4 : 2); k++) {
    const size = (b.road ? 0.62 : 0.42) * (0.75 + r() * 0.5);
    const [x, , z] = spot(s * (b.half + 0.1 + size * 0.7 + (k % 2) * 0.35), 0, e * (end - 0.5 - k * (b.road ? 0.95 : 0.8)));
    const y = Math.max(groundHeight(x, z), -1) + size * 0.22;
    statics.addTinted(crag(r, STONE[Math.floor(r() * 3)], at(x, y, z, r() * 6, [size * 1.25, size, size * 1.1])));
    fixed(RAPIER.ColliderDesc.ball(size * 0.8), x, y - size * 0.1, z);
  }
}
