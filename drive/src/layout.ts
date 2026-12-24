// Where everything stands. Pure data and maths (no three, no DOM): the world, the map
// panel and the tests all read it. Units are metres; +x is east, +z is south (towards the
// camera), y = 0 is the ground.
import { jobs, links, projects } from "./content";

export interface RoundRect { hx: number; hz: number; r: number }

export const ISLAND: RoundRect = { hx: 76, hz: 62, r: 28 };
/** Centre line of the ring road */
export const RING: RoundRect = { hx: 44, hz: 34, r: 14 };
export const ROAD_W = 7.5;
export const CROSS_Z = 10;
export const CROSS_W = 6.5;

/** Signed distance to a rounded rectangle's edge: negative inside */
export function roundRectDistance(x: number, z: number, s: RoundRect): number {
  const qx = Math.abs(x) - s.hx + s.r;
  const qz = Math.abs(z) - s.hz + s.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - s.r;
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
