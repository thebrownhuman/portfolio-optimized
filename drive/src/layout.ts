// Where everything stands. Pure data and maths (no three, no DOM): the world, the map
// panel and the tests all read it. Units are metres; +x is east, +z is south (towards the
// camera), y = 0 is the ground.
import { jobs, links, projects } from "./content";
import { Noise, smoothstep } from "./noise";

export interface RoundRect { hx: number; hz: number; r: number }

export const ISLAND: RoundRect = { hx: 88, hz: 82, r: 34 };
/** Centre line of the ring road, and its middle */
export const RING: RoundRect & { x: number; z: number } = { x: 0, z: 10, hx: 44, hz: 44, r: 14 };
export const NORTH = RING.z - RING.hz;
export const SOUTH = RING.z + RING.hz;
export const ROAD_W = 7.5;
export const CROSS_Z = 10;
export const CROSS_W = 6.5;

/** Length of a line. Math.hypot does the same with care for huge numbers, and takes ten times as long:
 *  the ground grid asks millions of times before the first picture */
const length = (x: number, z: number) => Math.sqrt(x * x + z * z);

/** Signed distance to a rounded rectangle's edge: negative inside */
export function roundRectDistance(x: number, z: number, s: RoundRect): number {
  const qx = Math.abs(x) - s.hx + s.r;
  const qz = Math.abs(z) - s.hz + s.r;
  return length(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - s.r;
}

/** Bays and headlands: [height in metres, x per metre, z per metre, shift] of waves added to the coast */
export const BAYS: [number, number, number, number][] = [[2.6, 0.075, 0.031, 0.8], [2.2, -0.027, 0.083, 2.1], [0.9, 0.19, 0.17, 0]];

/** Land beside the main island: [x, z, radius, how softly it joins] */
export const LANDS: [number, number, number, number][] = [
  [91, -78, 11, 9], // the lighthouse cape
  [-99, 80.5, 7, 2], // the palm islet, a wade away from the beach
];

/** Signed distance to the outer waterline's upper edge, as if no river ran through the island:
 *  negative on land, positive on the beach and at sea. */
export function outerCoast(x: number, z: number) {
  let d = roundRectDistance(x, z, ISLAND);
  for (const [a, fx, fz, shift] of BAYS) d -= a * Math.sin(x * fx + z * fz + shift);
  for (const [cx, cz, r, k] of LANDS) {
    const land = length(x - cx, z - cz) - r;
    const h = Math.max(k - Math.abs(d - land), 0) / k;
    d = Math.min(d, land) - (h * h * k) / 4;
  }
  return d;
}

/** A soft curve through all points, as points about `step` metres apart. Numbers behind x and z are blended along */
export function curve<T extends number[]>(points: T[], step: number): T[] {
  const out: T[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const n = Math.max(1, Math.round(length(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(b.map((_, j) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])))) as T);
    }
  }
  out.push([...points[points.length - 1]] as T);
  return out;
}

/** Sorts the pieces of some lines into squares of the map, so a spot only has to look at those within reach of it */
function sorted<P extends number[]>(lines: P[][], reach: (p: P) => number) {
  const [size, half] = [4, 32];
  const squares: [P, P][][] = Array.from({ length: 4 * half * half }, () => []);
  const none: [P, P][] = [];
  for (const line of lines) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const r = Math.max(reach(a), reach(b));
    const range = (k: 0 | 1) => [Math.max(-half, Math.floor((Math.min(a[k], b[k]) - r) / size)), Math.min(half - 1, Math.floor((Math.max(a[k], b[k]) + r) / size))];
    const [[x0, x1], [z0, z1]] = [range(0), range(1)];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) squares[(z + half) * 2 * half + x + half].push([a, b]);
  }
  return (x: number, z: number) => {
    const [i, j] = [Math.floor(x / size) + half, Math.floor(z / size) + half];
    return i < 0 || j < 0 || i >= 2 * half || j >= 2 * half ? none : squares[j * 2 * half + i];
  };
}

/** Arms of the sea that run through the land: [x, z, half width between the tops of the banks, depth], the way they flow */
type Reach = [x: number, z: number, half: number, deep: number];
export const RIVER: Reach[] = [
  [-112, 2, 11, 3.2], [-92, 13, 9, 2.8], [-77, 24, 9, 2.5],
  [-63, 29, 11.5, 2.4], // the lake
  [-44, 25.5, 6.6, 2.3], [-23, 25, 6.2, 2.2], [-9, 30.5, 6.4, 2.3], [2, 32, 6.4, 2.2],
  [15, 28.5, 7.4, 1.25], // the ford
  [29, 26.5, 6.6, 2.1], [44, 29.5, 6.6, 2.3], [58, 38, 7, 2.4], [72, 42, 7, 2.4], [88, 39, 9, 2.8], [112, 36, 12, 3.4],
];
/** An inlet in the north woods */
export const CREEK: Reach[] = [[-15.5, -62.5, 3.8, 1.5], [-14.5, -71, 4.6, 2], [-16, -81, 6.2, 2.4], [-13, -104, 9, 3.2]];
/** Small island in the lake: the bridges to the west land on it */
export const EYOT: [x: number, z: number, radius: number] = [-65, 30, 3.6];

/** The beach runs under the sea at this slope, so the car can wade before it swims */
export const SHORE_SLOPE = 0.2;
/** Metres that the coast rises by for each metre away from a bank: the bank itself is steeper than a beach */
const BANK = 2.2;

const channels = sorted([curve(RIVER, 2), curve(CREEK, 2)], (p) => p[2] + 10);

/** The river or the inlet at a spot: like coast(), and which way the water runs there. Far from both, -20 */
export function inlandWater(x: number, z: number): [distance: number, flowX: number, flowZ: number] {
  let [best, fx, fz] = [-20, 0, 0];
  const pieces = channels(x, z);
  if (!pieces.length) return [best, fx, fz];
  const ragged = 0.45 * Math.sin(x * 0.52 + z * 0.31) + 0.3 * Math.sin(z * 0.93 - x * 0.71 + 2);
  for (const [a, b] of pieces) {
    const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)));
    const [ex, ez] = [x - a[0] - ux * t, z - a[1] - uz * t];
    const wide = a[2] + (b[2] - a[2]) * t;
    const e2 = ex * ex + ez * ez;
    if (e2 > (wide + 10) * (wide + 10)) continue;
    const off = Math.sqrt(e2) + ragged;
    // Round at the bottom, up to the top of the banks
    const d = off < wide ? ((a[3] + (b[3] - a[3]) * t) / SHORE_SLOPE) * (1 - Math.max(0, off / wide) ** 2) : (wide - off) * BANK;
    if (d > best) {
      const long = length(ux, uz);
      [best, fx, fz] = [d, ux / long, uz / long];
    }
  }
  if (best > -20) {
    const land = (length(x - EYOT[0], z - EYOT[1]) - EYOT[2]) * 1.6;
    if (land < best) [best, fx, fz] = [land, 0, 0];
  }
  return [best, fx, fz];
}

/** Signed distance to the upper edge of any waterline, the river's too. Beside the river it grows faster than the metres do */
export function coast(x: number, z: number, inland = inlandWater(x, z)[0]) {
  const d = outerCoast(x, z);
  if (inland <= -20) return d;
  // Mouths have round corners
  const h = Math.max(5 - Math.abs(d - inland), 0) / 5;
  return Math.max(d, inland) + (h * h * 5) / 4;
}

/** Signed distance to the ring road's centre line */
export const ringDistance = (x: number, z: number) => roundRectDistance(x - RING.x, z - RING.z, RING);

export const onRing = (x: number, z: number, margin = 0) => Math.abs(ringDistance(x, z)) < ROAD_W / 2 + margin;

/** Straight roads as [x, z, half width x, half depth z] */
export const STREETS: [number, number, number, number][] = [
  [0, CROSS_Z, RING.hx, CROSS_W / 2],
  [0, (CROSS_Z + SOUTH) / 2, CROSS_W / 2, (SOUTH - CROSS_Z) / 2],
  [0, (NORTH - 10) / 2, CROSS_W / 2, (-NORTH - 10) / 2],
];

export const onRoad = (x: number, z: number, margin = 0) =>
  onRing(x, z, margin) ||
  STREETS.some(([cx, cz, hx, hz]) => Math.abs(x - cx) < hx + margin && Math.abs(z - cz) < hz + margin);

export type PlaceKind = "career" | "project" | "contact" | "about" | "education" | "skills" | "bowling" | "ramp" | "lap";

export interface Place {
  id: string;
  kind: PlaceKind;
  /** Index into jobs / projects / links */
  index: number;
  /** Centre of the painted pad */
  x: number;
  z: number;
  /** Heading in radians when travelling here from the map; 0 = south, PI = north */
  heading: number;
}

const place = (id: string, kind: PlaceKind, x: number, z: number, heading = Math.PI, index = 0): Place =>
  ({ id, kind, index, x, z, heading });

export const ARCH_Z = [3, -7.5, -18];
export const PROJECT_X = projects.map((_, i) => (i - 2) * 18);
export const BILLBOARD_Z = -45.5;
export const LINK_X = links.map((_, i) => (i - 2) * 12);
export const LINK_Z = 62;

/** The pile of books, and the jump */
export const BOOKS = { x: -23, z: 41 };
export const RAMP = { x: 20, z: 43, landX: 34.2 };

export const places: Place[] = [
  ...jobs.map((j, i) => place(j.id, "career", -RING.hx, ARCH_Z[i], Math.PI, i)),
  ...projects.map((p, i) => place(p.slug, "project", PROJECT_X[i], -41, Math.PI, i)),
  ...links.map((l, i) => place(l.id, "contact", LINK_X[i], LINK_Z + 4.5, Math.PI, i)),
  place("about", "about", -23, -5),
  place("education", "education", BOOKS.x, BOOKS.z + 5.5),
  place("skills", "skills", 23, -4),
  place("bowling", "bowling", 57, 21),
  place("ramp", "ramp", 11, RAMP.z, Math.PI / 2),
  place("lap", "lap", RING.hx, 4),
];

/** Stone slabs as thick lines: [x, z, x, z, half width] */
export const PATHS: [number, number, number, number, number][] = [
  [-11, -2.2, 11, -2.2, 7.6],
  [-23, 7, -23, -5, 1.5], [-23, -5, -23, -5, 3.3], [-23, -5, -16, -5, 1.2],
  [23, 7, 23, -4, 1.5], [23, -4, 23, -4, 3.3],
  [-23, 13, -23, 17.5, 1.4], [-23, 46.5, -23, 46.5, 3.2], [-23, 46.5, -23, 51, 1.5],
];

/** Signed distance to the closest stone path */
export function pathDistance(x: number, z: number) {
  let d = Infinity;
  for (const [ax, az, bx, bz, r] of PATHS) {
    const [ux, uz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
    d = Math.min(d, length(x - ax - ux * t, z - az - uz * t) - r);
  }
  return d;
}

/** Dirt tracks that wheels have worn into the ground: points along the middle */
const TRACKS: [x: number, z: number][][] = [
  // Through the north woods, over the hill and across the inlet
  [[46, -23], [55, -32], [58, -46], [54, -60], [43, -67], [30, -67], [17, -66], [4, -64], [-9, -66.5], [-21, -66.5], [-33, -64], [-46, -61], [-55, -50], [-55, -37], [-46, -23]],
  // West: past the scanner, over the lake by way of its islet, and back along the beach
  [[-46, 13], [-55, 11], [-63, 13], [-65.5, 21], [-65, 30], [-63, 40], [-62, 48], [-55, 58], [-42, 55]],
  // The ford
  [[13, 12], [15.5, 20], [15, 28.5], [10, 36], [5, 43], [1, 47]],
  // From the books' bridge to the south road
  [[-23, 31], [-23.4, 33.6], [-27.6, 35.4], [-32.6, 39.6], [-34.6, 46], [-34, 53]],
  // East: from the bowling lane over the river to the wreck
  [[58, 23], [65, 24.6], [69.6, 28.6], [70.5, 34], [70.5, 42], [70.5, 50], [73, 58], [66, 68], [52, 60], [43, 51]],
];
export const TRAILS = TRACKS.map((points) => curve(points, 2));
const trails = sorted(TRAILS, () => 8);

/** Distance to the middle of the closest dirt track, 8 if none is near */
export function trailDistance(x: number, z: number) {
  let best = 64;
  for (const [[ax, az], b] of trails(x, z)) {
    const [ux, uz] = [b[0] - ax, b[1] - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    best = Math.min(best, (x - ax - ux * t) ** 2 + (z - az - uz * t) ** 2);
  }
  return Math.sqrt(best);
}

/** A bridge lies along `turn` (0 = north to south), from bank to bank. rise: how much higher its middle is than its ends */
export interface Bridge { x: number; z: number; turn: number; length: number; half: number; rise: number; road: boolean }

/** Laid over the water at a spot: as long as it must be for both of its edges to end on land */
function span(x: number, z: number, turn: number, half: number, road = false): Bridge {
  const [sx, cx] = [Math.sin(turn), Math.cos(turn)];
  const dry = (t: number) => [-half, 0, half].every((s) => coast(x + sx * t + cx * s, z + cx * t - sx * s) < -0.8);
  let [from, to] = [0, 0];
  while (!dry(from)) from -= 0.25;
  while (!dry(to)) to += 0.25;
  const [middle, length] = [(from + to) / 2, to - from + 1.6];
  return { x: x + sx * middle, z: z + cx * middle, turn, length, half, rise: road ? 0.3 : 0.45, road };
}
export const BRIDGES: Bridge[] = [
  span(-RING.hx, 25.5, 0, ROAD_W / 2 + 0.7, true), span(0, 31.8, 0, CROSS_W / 2 + 0.7, true), span(RING.hx, 29.5, 0, ROAD_W / 2 + 0.7, true),
  span(-23, 25, 0, 2.5),
  span(-65.5, 21, 0.03, 2.4), span(-64, 36, 0.2, 2.4),
  span(70.5, 42, 0, 2.5),
  span(-15, -66.5, Math.PI / 2, 2.5),
];

/** Height of the deck under a spot, or null beside every bridge */
export function deckHeight(x: number, z: number) {
  for (const b of BRIDGES) {
    const [dx, dz] = [x - b.x, z - b.z];
    const [along, off] = [dx * Math.sin(b.turn) + dz * Math.cos(b.turn), dx * Math.cos(b.turn) - dz * Math.sin(b.turn)];
    if (Math.abs(off) <= b.half && Math.abs(along) <= b.length / 2) return deckRise(b, along);
  }
  return null;
}
export const deckRise = (b: Bridge, along: number) => 0.05 + b.rise * (1 - ((2 * along) / b.length) ** 2);

/** Asphalt or the deck of a bridge */
export const onHard = (x: number, z: number) => onRoad(x, z) || deckHeight(x, z) !== null;
/** What wheels stand on: the deck of a bridge, or the ground */
export const floorHeight = (x: number, z: number) => deckHeight(x, z) ?? groundHeight(x, z);

/** Places kept free of grass: [x, z, half width x, half depth z] */
export const BARE: [number, number, number, number][] = [
  [23, 43, 16, 3.4], [57, 2, 4.4, 24], [66, 1, 3.6, 8], [0, 64.5, 34, 7], [-16, -7.8, 2.2, 2.2], [23, -12, 6, 2.6], [-31, -10, 2.4, 2.6],
  [-13, 3.4, 3.4, 2.4], [-7, 18.5, 2.4, 2.4], [-60, -1.6, 3.2, 5.2], [-53.4, -2.6, 2.4, 0.9],
  [-35, 4.4, 2.8, 1.5], [30.2, -13.6, 1.3, 1.3], [34.35, -11.4, 1.2, 1.2], [28.44, -9.24, 1.2, 1.2], [-28.4, 41, 1.5, 1.1],
];

/** The body scanner, and its screen: x, z */
export const SCANNER = { x: -60, z: -2, screenX: -53.4, screenZ: -2.6 };

export const SPAWN = { x: -1.5, z: CROSS_Z, heading: Math.PI / 2 };

export const SKILL_CRATES = { x: 23, z: -12 };
export const BOWLING = { x: 57, ballZ: 15, pinZ: -10, width: 6 };

/** Sand dunes: [x, z, radius on the ground, height]. Each is the top of a buried ball */
export const DUNES: [number, number, number, number][] = [
  [-62, -16, 7, 1.5], [-74, 4, 8, 1.8], [-70, 55, 7, 1.4], [-62, -48, 7, 1.5],
  [70, -32, 7, 1.6], [66, -52, 7, 1.4], [62, 58, 7, 1.5], [48, 69, 5, 1.0],
  [-14, -22, 5, 1.0], [14, -22, 5.5, 1.1], [-10, 44.5, 4.5, 0.9], [-46, 70, 5, 1.0],
];

/** Radius of the ball whose top is a dune */
export const duneBall = (r: number, h: number) => (r * r + h * h) / (2 * h);

export const SHORE_WIDTH = 24;
export const SEA_LEVEL = -0.75;

/** Half size of the piece of sea floor that is modelled */
export const FLOOR = { hx: 120, hz: 114 };

/** Height of the bare island: flat, with dunes on it and a beach around it */
export function bedHeight(x: number, z: number, d = coast(x, z)) {
  let top = d > 0 ? -SHORE_SLOPE * Math.min(d, SHORE_WIDTH) : 0;
  for (const [dx, dz, r, h] of DUNES) {
    const d2 = (x - dx) ** 2 + (z - dz) ** 2;
    const ball = duneBall(r, h);
    if (d2 < ball * ball) top = Math.max(top, Math.sqrt(ball * ball - d2) - ball + h);
  }
  return top;
}

/** Signed distance to the closest road edge: negative on the road */
export function roadDistance(x: number, z: number) {
  let d = Math.abs(ringDistance(x, z)) - ROAD_W / 2;
  for (const [cx, cz, hx, hz] of STREETS) d = Math.min(d, roundRectDistance(x - cx, z - cz, { hx, hz, r: 0 }));
  return d;
}

/** Wooden pier running out from the boardwalk: centre x, from z to z, half width */
export const PIER = { x: 29.5, from: 70.5, to: 104, half: 2.2, top: 0.12 };

/** Small lanterns on posts: [x, z] */
export const LANTERNS: [number, number][] = [
  [-19.4, -3], [19.4, -3], [-12.5, 6], [12.5, 6],
  [-26.9, 44], [-19.2, 44.6], [-26.8, -2.2], [26.9, -2.2],
  [53, 21.5], [61, 21.5], [-27, -43.4], [-9, -43.4], [9, -43.4], [27, -43.4],
  [-18, 71.8], [-6, 71.8], [6, 71.8], [18, 71.8],
];

/** Benches: [x, z, heading of the seat] */
export const BENCHES: [number, number, number][] = [
  [-15, -7.4, 0.3], [15, -7.4, -0.3], [-28, 48.4, 0.8], [51.8, 17, 1.2], [-31.4, 66, 1.5708], [18, -40, 0.1], [-18, -40, -0.1], [38.4, 7, -1.5708],
];

/** Stacks of wooden crates: [x, z] */
export const CRATES: [number, number][] = [[35, 74], [-36, 65], [64.6, 30], [37.5, -41]];

/** Crates of legacy code. Do not touch */
export const LEGACY: [number, number][] = [[-57, -33], [8.5, -27.5], [-54, -9], [35, -16], [50, -26]];

/** On its cape, sweeping the island with its beam at night */
export const LIGHTHOUSE = { x: LANDS[0][0] + 1, z: LANDS[0][1] - 1 };

/** Camp fire next to the tent */
export const FIRE = { x: -16, z: -7.8 };

/** Ring of fire behind the ramp, where a boosted jump is at its highest. It faces the camera a little */
export const HOOP = { x: 28.6, y: 3.6, z: RAMP.z, r: 2.7, turn: 0.44 };

/** Robot arm that stamps invoices, beside the first job */
export const STAMPER = { x: -35, z: 4.9 };

/** Little tower crane next to the crates of skills. It carries a crate between two stands: their directions, seen from the mast */
export const CRANE = { x: 30.2, z: -13.6, height: 7.8, reach: 4.7, stands: [1.08, -0.38], stand: 1.3 };

/** Open book beside the pile of closed ones */
export const BOOK = { x: -28.4, z: BOOKS.z };

/** Where the camp's dog sleeps, and how far it goes from there */
export const DOG = { x: -20.2, z: -7.4, roam: 2.6 };

/** Washing line behind the tent: from x to x */
export const WASHING = { from: -30.8, to: -26.9, y: 2.5, z: -13.6 };

/** Snow globe, in sight of where the car starts */
export const GLOBE = { x: -7, z: 18.5 };

/** Old ship on the south-east beach */
export const WRECK = { x: 84, z: 64, turn: 0.9 };

/** Treasure on the islet, and the palms that show the way there: [x, z] */
export const CHEST = { x: LANDS[1][0] - 0.6, z: LANDS[1][1] - 1.4, turn: 0.35 };
export const ISLET_PALMS: [number, number][] = [[LANDS[1][0] - 4, LANDS[1][1] - 2.6], [LANDS[1][0] + 1.6, LANDS[1][1] - 4.6], [LANDS[1][0] - 3.6, LANDS[1][1] + 2.6]];

/** Buoys at sea: [x, z] */
export const BUOYS: [number, number][] = [[52, 95], [-24, 97], [103, 10], [-103, -10], [12, 100]];

/** Logs to bounce over: [x, z, angle] */
export const LOGS: [number, number, number][] = [
  [66, 6, 0], [66, 2.5, 0.08], [66, -1, -0.06], [66, -4.5, 0.05],
];

/** The hill in the north woods: a flat top to stop on, and slopes that a 4x4 can climb */
export const LOOKOUT = { x: 30, z: -67, r: 17, top: 3.5, h: 5.2 };

/** Coffees: [x, y, z] */
export const COFFEES: [number, number, number][] = [
  [-14, 2, -22],
  [26.5, 4.6, 43],
  [-74, 2.8, 4],
  [LOOKOUT.x, LOOKOUT.h + 1.1, LOOKOUT.z],
  [36, 1, -26],
  [EYOT[0], 1, EYOT[1]],
  [-34, 1, 66],
  [57, 1, -20],
  [-44, 1, -66],
  [44, 1, 74],
];

/** Lap checkpoints in order around the ring, starting at the start line */
export const CHECKPOINTS: [number, number][] = [
  [RING.hx, 0], [39.9, NORTH + 4.1], [0, NORTH], [-39.9, NORTH + 4.1],
  [-RING.hx, 0], [-39.9, SOUTH - 4.1], [0, SOUTH], [39.9, SOUTH - 4.1],
];

/** Closest point on a road, with the road's direction, for putting the car back */
export function nearestRoad(x: number, z: number): { x: number; z: number; heading: number } {
  const spots: { x: number; z: number; heading: number }[] = [];
  for (let k = -5; k <= 5; k++) {
    spots.push({ x: k * 6, z: NORTH, heading: Math.PI / 2 }, { x: k * 6, z: SOUTH, heading: Math.PI / 2 }, { x: k * 7.4, z: CROSS_Z, heading: Math.PI / 2 });
    for (const x of [-RING.hx, RING.hx]) spots.push({ x, z: RING.z + k * 5.6, heading: Math.PI });
  }
  for (const s of [20, 42]) spots.push({ x: 0, z: s, heading: 0 });
  // Not on a bridge: its railings leave little room to turn
  return spots.filter((s) => coast(s.x, s.z) < -4).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
}

// ---- the lie of the land

/** Built-up areas, flat and free of trees: [x, z, half width x, half depth z] */
export const YARDS: [number, number, number, number][] = [
  [0, -0.5, 17, 8.5], // the name
  [25.5, 43, 12.5, 5], // ramp
  [61.5, 4.5, 9.5, 22.5], // bowling and logs
  [0, 70, 34, 12], // contact shore
  [0, -42, 46, 6], // billboards
  [-24.5, -8.5, 11.5, 6.5], // camp
  [-20.5, 42.5, 7.5, 6.5], // books
  [23, -9, 7, 9], // crates
  [-44, -7, 6, 15], // arches
];

/** Spots the trees and the hills must leave alone: [x, z, radius] */
export const KEEP_FREE: [number, number, number][] = [
  ...LANTERNS.map(([x, z]): [number, number, number] => [x, z, 1]),
  ...BENCHES.map(([x, z]): [number, number, number] => [x, z, 1.6]),
  ...[...CRATES, ...LEGACY].map(([x, z]): [number, number, number] => [x, z, 2.4]),
  // Way into the body scanner
  [SCANNER.x, SCANNER.z + 8, 2.4], [SCANNER.x, SCANNER.z, 4], [SCANNER.screenX, SCANNER.screenZ, 2],
  [PIER.x, 76, 3], [PIER.x, 82, 3], [LIGHTHOUSE.x, LIGHTHOUSE.z, 7], [WRECK.x, WRECK.z, 8], [GLOBE.x, GLOBE.z, 2.6],
];

/** Pond under the waterfall: half sizes, and how high the water stands */
export const POND = { x: -28.4, z: -21.8, hx: 5.4, hz: 2.7, level: 0.42 };
/** Brook from the pond to a culvert under the road: [x, z, half width, water level] */
export const BROOK: [number, number, number, number][] = [
  [-24.4, -20.6, 1.2, POND.level], [-20.6, -18.2, 0.8, 0.36], [-16.2, -17.3, 0.75, 0.29], [-11.6, -17.1, 0.7, 0.22], [-7.4, -14.8, 0.7, 0.15], [-4.4, -14.2, 0.55, 0.1],
];
/** Stones the brook runs around: [x, z, radius] */
export const STONES: [number, number, number][] = [
  [-22.4, -19.5, 0.36], [-18.4, -17.45, 0.34], [-14, -17.5, 0.3], [-9.6, -15.7, 0.32], [-30.9, -24.2, 0.5], [-26.7, -24.1, 0.45],
];
/** Rock face the water falls from: it looks south */
export const FALLS = { x: -28.8, z: -25.6, top: 3.3, half: 1.15 };

/** Signed distance to the edge of the pond or the brook (negative in the water), and the water level there */
export function freshWater(x: number, z: number): [distance: number, level: number] {
  if (x < -40 || x > 0 || z < -32 || z > -9) return [20, 0];
  const wobble = 0.3 * Math.sin(x * 1.13 + z * 0.7) + 0.2 * Math.sin(z * 1.71 - x * 0.53 + 1.2);
  let d = roundRectDistance(x - POND.x, z - POND.z, { hx: POND.hx, hz: POND.hz, r: POND.hz });
  let level = POND.level;
  let ragged = 1;
  for (let i = 1; i < BROOK.length; i++) {
    const [ax, az, ar, al] = BROOK[i - 1];
    const [bx, bz, br, bl] = BROOK[i];
    const [ux, uz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    const e = length(x - ax - ux * t, z - az - uz * t) - ar - (br - ar) * t;
    if (e < d) {
      d = e;
      level = al + (bl - al) * t;
      ragged = 0.35;
    }
  }
  return [d + wobble * ragged, level];
}

/** Distance to the closest thing that needs level ground */
export function levelDistance(x: number, z: number) {
  let d = Math.min(roadDistance(x, z), pathDistance(x, z));
  for (const [cx, cz, hx, hz] of YARDS) d = Math.min(d, roundRectDistance(x - cx, z - cz, { hx, hz, r: 0 }));
  for (const [cx, cz, hx, hz] of BARE) d = Math.min(d, roundRectDistance(x - cx, z - cz, { hx, hz, r: 0 }));
  for (const [cx, cz, r] of KEEP_FREE) d = Math.min(d, length(x - cx, z - cz) - r);
  for (const p of places) d = Math.min(d, length(x - p.x, z - p.z) - 4.5);
  for (const [cx, y, cz] of COFFEES) if (y < 1.5) d = Math.min(d, length(x - cx, z - cz) - 2);
  return d;
}

const swell = new Noise(23);

/** Knolls and bumps between the roads, and the banks of the brook. Never below the flat middle of the island */
export function hills(x: number, z: number, d = coast(x, z)) {
  if (d > -4) return 0;
  const [water, level] = freshWater(x, z);
  const knoll = smoothstep(0.42, 0.8, swell.fbm(x / 19 + 9, z / 19 + 5, 2));
  const bump = smoothstep(0.35, 0.95, swell.value(x / 5.3 + 70, z / 5.3 + 30));
  let top = (knoll * 1.6 + bump * 0.4) * smoothstep(1.5, 5, water) * smoothstep(-4, -13, d);
  const bank = water < 4 ? (level + 0.16) * smoothstep(-0.3 - level * 1.5, 0.4, water) * (1 - smoothstep(0.9, 3.6, water)) : 0;
  const lookout = LOOKOUT.h * smoothstep(LOOKOUT.r, LOOKOUT.top, length(x - LOOKOUT.x, z - LOOKOUT.z) + bump * 0.8) * smoothstep(-4, -16, d);
  if (!top && !bank) return lookout;
  const near = levelDistance(x, z);
  top *= smoothstep(0.6, 6, near);
  return Math.max(lookout, top, bank * smoothstep(0, 1.4, near));
}

/** Height of the ground you see and drive on */
export function groundHeight(x: number, z: number, d = coast(x, z)) {
  return d > -4 ? bedHeight(x, z, d) : Math.max(bedHeight(x, z, d), hills(x, z, d));
}
