// Where everything stands. Pure data and maths (no three, no DOM): the world, the map
// panel and the tests all read it. Units are metres; +x is east, +z is south (towards the
// camera), y = 0 is the ground.
import { jobs, links, projects } from "./content";
import { Noise, smoothstep } from "./noise";

export interface RoundRect { hx: number; hz: number; r: number }

export const ISLAND: RoundRect = { hx: 76, hz: 62, r: 28 };
/** Centre line of the ring road */
export const RING: RoundRect = { hx: 44, hz: 34, r: 14 };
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
  [80, -60, 11, 9], // the lighthouse cape
  [-88, 63, 7, 2], // the palm islet, a wade away from the beach
];

/** Signed distance to the waterline's upper edge: negative on land, positive on the beach and at sea.
 *  shaders.ts builds shore() from the same numbers */
export function coast(x: number, z: number) {
  let d = roundRectDistance(x, z, ISLAND);
  for (const [a, fx, fz, shift] of BAYS) d -= a * Math.sin(x * fx + z * fz + shift);
  for (const [cx, cz, r, k] of LANDS) {
    const land = length(x - cx, z - cz) - r;
    const h = Math.max(k - Math.abs(d - land), 0) / k;
    d = Math.min(d, land) - (h * h * k) / 4;
  }
  return d;
}

export const onRing = (x: number, z: number, margin = 0) =>
  Math.abs(roundRectDistance(x, z, RING)) < ROAD_W / 2 + margin;

/** Straight roads as [x, z, half width x, half depth z] */
export const STREETS: [number, number, number, number][] = [
  [0, CROSS_Z, RING.hx, CROSS_W / 2],
  [0, (CROSS_Z + RING.hz) / 2, CROSS_W / 2, (RING.hz - CROSS_Z) / 2],
  [0, (-RING.hz - 10) / 2, CROSS_W / 2, (RING.hz - 10) / 2],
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
export const LINK_Z = 42;

export const places: Place[] = [
  ...jobs.map((j, i) => place(j.id, "career", -RING.hx, ARCH_Z[i], Math.PI, i)),
  ...projects.map((p, i) => place(p.slug, "project", PROJECT_X[i], -41, Math.PI, i)),
  ...links.map((l, i) => place(l.id, "contact", LINK_X[i], 46.5, Math.PI, i)),
  place("about", "about", -23, -5),
  place("education", "education", -23, 26.5),
  place("skills", "skills", 23, -4),
  place("bowling", "bowling", 57, 21),
  place("ramp", "ramp", 11, 23, Math.PI / 2),
  place("lap", "lap", RING.hx, 4),
];

/** Stone slabs as thick lines: [x, z, x, z, half width] */
export const PATHS: [number, number, number, number, number][] = [
  [-11, -2.2, 11, -2.2, 7.6],
  [-23, 7, -23, -5, 1.5], [-23, -5, -23, -5, 3.3], [-23, -5, -16, -5, 1.2],
  [23, 7, 23, -4, 1.5], [23, -4, 23, -4, 3.3],
  [-23, 13, -23, 16, 1.4], [-23, 26.5, -23, 26.5, 3.2], [-23, 26.5, -23, 31, 1.5],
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

/** Places kept free of grass: [x, z, half width x, half depth z] */
export const BARE: [number, number, number, number][] = [
  [23, 23, 16, 3.4], [57, 2, 4.4, 24], [66, 1, 3.6, 8], [0, 44.5, 34, 7], [-16, -7.8, 2.2, 2.2], [23, -12, 6, 2.6], [-31, -10, 2.4, 2.6],
  [-13, 3.4, 3.4, 2.4], [-7, 18.5, 2.4, 2.4], [-60, -1.6, 3.2, 5.2], [-53.4, -2.6, 2.4, 0.9],
  [-35, 4.4, 2.8, 1.5], [30.2, -13.6, 1.3, 1.3], [34.35, -11.4, 1.2, 1.2], [28.44, -9.24, 1.2, 1.2], [-28.4, 21, 1.5, 1.1],
];

/** The body scanner, and its screen: x, z */
export const SCANNER = { x: -60, z: -2, screenX: -53.4, screenZ: -2.6 };

export const SPAWN = { x: -1.5, z: CROSS_Z, heading: Math.PI / 2 };

export const SKILL_CRATES = { x: 23, z: -12 };
export const BOWLING = { x: 57, ballZ: 15, pinZ: -10, width: 6 };
export const RAMP = { x: 20, z: 23, landX: 34.2 };

/** Sand dunes: [x, z, radius on the ground, height]. Each is the top of a buried ball */
export const DUNES: [number, number, number, number][] = [
  [-62, -14, 7, 1.5], [-66, 20, 8, 1.8], [-56, 33, 6, 1.2], [-50, -48, 6, 1.3],
  [64, -36, 7, 1.6], [54, -44, 5.5, 1.1], [60, 42, 7, 1.5], [44, 47, 5, 1.0],
  [-14, -22, 5, 1.0], [14, -22, 5.5, 1.1], [-12, 24, 4.5, 0.9], [-45, 49, 5, 1.0],
];

/** Radius of the ball whose top is a dune */
export const duneBall = (r: number, h: number) => (r * r + h * h) / (2 * h);

/** The beach runs under the sea at this slope, so the car can wade before it swims */
export const SHORE_SLOPE = 0.2;
export const SHORE_WIDTH = 24;
export const SEA_LEVEL = -0.75;

/** Half size of the piece of sea floor that is modelled */
export const FLOOR = { hx: 108, hz: 94 };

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
  let d = Math.abs(roundRectDistance(x, z, RING)) - ROAD_W / 2;
  for (const [cx, cz, hx, hz] of STREETS) d = Math.min(d, roundRectDistance(x - cx, z - cz, { hx, hz, r: 0 }));
  return d;
}

/** Wooden pier running out from the boardwalk: centre x, from z to z, half width */
export const PIER = { x: 29.5, from: 50.5, to: 84, half: 2.2, top: 0.12 };

/** Small lanterns on posts: [x, z] */
export const LANTERNS: [number, number][] = [
  [-19.4, -3], [19.4, -3], [-12.5, 6], [12.5, 6],
  [-26.9, 24], [-19.2, 24.6], [-26.8, -2.2], [26.9, -2.2],
  [53, 21.5], [61, 21.5], [-27, -43.4], [-9, -43.4], [9, -43.4], [27, -43.4],
  [-18, 51.8], [-6, 51.8], [6, 51.8], [18, 51.8],
];

/** Benches: [x, z, heading of the seat] */
export const BENCHES: [number, number, number][] = [
  [-15, -7.4, 0.3], [15, -7.4, -0.3], [-28, 28.4, 0.8], [51.8, 17, 1.2], [-31.4, 46, 1.5708], [18, -40, 0.1], [-18, -40, -0.1], [38.4, 7, -1.5708],
];

/** Stacks of wooden crates: [x, z] */
export const CRATES: [number, number][] = [[35, 54], [-36, 45], [51.5, 28.5], [37.5, -41]];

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
export const BOOK = { x: -28.4, z: 21 };

/** Where the camp's dog sleeps, and how far it goes from there */
export const DOG = { x: -20.2, z: -7.4, roam: 2.6 };

/** Washing line behind the tent: from x to x */
export const WASHING = { from: -30.8, to: -26.9, y: 2.5, z: -13.6 };

/** Snow globe, in sight of where the car starts */
export const GLOBE = { x: -7, z: 18.5 };

/** Old ship on the south-east beach */
export const WRECK = { x: 73, z: 47, turn: 0.9 };

/** Treasure on the islet, and the palms that show the way there: [x, z] */
export const CHEST = { x: LANDS[1][0] - 0.6, z: LANDS[1][1] - 1.4, turn: 0.35 };
export const ISLET_PALMS: [number, number][] = [[LANDS[1][0] - 4, LANDS[1][1] - 2.6], [LANDS[1][0] + 1.6, LANDS[1][1] - 4.6], [LANDS[1][0] - 3.6, LANDS[1][1] + 2.6]];

/** Buoys at sea: [x, z] */
export const BUOYS: [number, number][] = [[52, 74], [-24, 76], [90, 14], [-90, -6], [12, 80]];

/** Logs to bounce over: [x, z, angle] */
export const LOGS: [number, number, number][] = [
  [66, 6, 0], [66, 2.5, 0.08], [66, -1, -0.06], [66, -4.5, 0.05],
];

/** Coffees: [x, y, z] */
export const COFFEES: [number, number, number][] = [
  [-14, 2, -22],
  [26.5, 4.6, 23],
  [-66, 2.8, 20],
  [9, 1, -52],
  [36, 1, -26],
  [66, 1, -30],
  [-34, 1, 46],
  [57, 1, -20],
  [-52, 1, -42],
  [44, 1, 52],
];

/** Lap checkpoints in order around the ring, starting at the start line */
export const CHECKPOINTS: [number, number][] = [
  [RING.hx, 0], [39.9, -29.9], [0, -RING.hz], [-39.9, -29.9],
  [-RING.hx, 0], [-39.9, 29.9], [0, RING.hz], [39.9, 29.9],
];

/** Closest point on a road, with the road's direction, for putting the car back */
export function nearestRoad(x: number, z: number): { x: number; z: number; heading: number } {
  const spots: { x: number; z: number; heading: number }[] = [];
  for (let k = -5; k <= 5; k++) {
    spots.push({ x: k * 6, z: -RING.hz, heading: Math.PI / 2 }, { x: k * 6, z: RING.hz, heading: Math.PI / 2 }, { x: k * 7.4, z: CROSS_Z, heading: Math.PI / 2 });
    if (Math.abs(k) < 4) spots.push({ x: -RING.hx, z: k * 6, heading: Math.PI }, { x: RING.hx, z: k * 6, heading: Math.PI });
  }
  return spots.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
}

// ---- the lie of the land

/** Built-up areas, flat and free of trees: [x, z, half width x, half depth z] */
export const YARDS: [number, number, number, number][] = [
  [0, -0.5, 17, 8.5], // the name
  [25.5, 23, 12.5, 5], // ramp
  [61.5, 4.5, 9.5, 22.5], // bowling and logs
  [0, 50, 34, 12], // contact shore
  [0, -42, 46, 6], // billboards
  [-24.5, -8.5, 11.5, 6.5], // camp
  [-20.5, 22.5, 7.5, 6.5], // books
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
  [PIER.x, 56, 3], [PIER.x, 62, 3], [LIGHTHOUSE.x, LIGHTHOUSE.z, 7], [WRECK.x, WRECK.z, 8], [GLOBE.x, GLOBE.z, 2.6],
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
  if (!top && !bank) return 0;
  const near = levelDistance(x, z);
  top *= smoothstep(0.6, 6, near);
  return Math.max(top, bank * smoothstep(0, 1.4, near));
}

/** Height of the ground you see and drive on */
export function groundHeight(x: number, z: number) {
  const d = coast(x, z);
  return d > -4 ? bedHeight(x, z, d) : Math.max(bedHeight(x, z, d), hills(x, z, d));
}
