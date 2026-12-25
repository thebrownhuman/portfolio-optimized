// The shape of the off-roader, built from code: painted plates with broken edges over a dark
// frame, a cage that slopes down to an open bed, and wheels on arms that really move.
// Local space matches the physics body: +z is forward, +x is left, and the ground is
// RIDE_HEIGHT below the origin.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Kit } from "./carPaint";
import { Batch, at, blob, box, cyl, hull, onto, plate, rod, type Vec2, type Vec3 } from "./geo";
import { C } from "./palette";
import { WHEELS, WHEEL_RADIUS as R } from "./vehicle";

export const AXLE_Y = -0.23;
/** Wider than the wheels the physics knows about: they fill the arches */
const TYRE_WIDTH = 0.42;

const PLASTIC = "#17141b";
const TRIM = "#26222b";
const VOID = "#08070a";
const TYRE = "#19161c";
const LUG = "#221e25";
const STEEL = "#b9b4ae";
const IRON = "#4a454f";
/** Bodywork is modelled in yellow, the paint shop makes it any colour */
const BODY = C.yellow;

const SIDES = [1, -1] as const;

/** A chamfered bar between two points. w is across, h is up */
function beam(a: Vec3, b: Vec3, w: number, h: number) {
  const [x, y] = [w / 2, h / 2];
  const c = Math.min(x, y) * 0.55;
  const from = new THREE.Vector3(...a);
  const ahead = new THREE.Vector3(...b).sub(from);
  const length = ahead.length();
  const across = new THREE.Vector3(0, 1, 0).cross(ahead).normalize();
  const up = ahead.clone().cross(across).normalize();
  return plate([[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]], length, 0.006)
    .applyMatrix4(new THREE.Matrix4().makeBasis(across, up, ahead.normalize()).setPosition(from));
}

/** Moves every corner of a window outwards, for the frame around it */
function grow(points: Vec2[], by: number): Vec2[] {
  const [cx, cy] = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  return points.map(([x, y]) => [x + Math.sign(x - cx) * by, y + Math.sign(y - cy) * by]);
}

/** Puts a plate drawn in (z, height) on a side of the car. foot and head: [x, y] of the plane's lower and upper edge */
const flank = (s: number, foot: Vec2, head: Vec2) => onto([s * foot[0], foot[1], 0], [0, 0, -s], [s * (head[0] - foot[0]), head[1] - foot[1], 0]);
/** The same drawing for both sides: seen from the right, forward is the other way */
const facing = (s: number, points: Vec2[]): Vec2[] => points.map(([z, y]) => [-s * z, y]);

/* ---------- Wheels ---------- */

export function wheelGeometry() {
  const k = new Kit();
  const side = Math.PI / 2;
  const half = TYRE_WIDTH / 2;
  // Tyre with square shoulders, open in the middle for the rim
  const tyre = new THREE.LatheGeometry([[0.6, -0.9], [0.74, -1], [0.88, -0.95], [0.95, -0.72], [0.955, 0], [0.95, 0.72], [0.88, 0.95], [0.74, 1], [0.6, 0.9]].map(([r, y]) => new THREE.Vector2(r * R, y * half)), 30);
  k.add(tyre, TYRE, "rubber", at(0, 0, 0, 0, 1, 0, side));
  // Mud-terrain tread: big blocks in staggered rows, lugs that climb over the shoulder
  const LUGS = 15;
  for (let i = 0; i < LUGS; i++) {
    for (const s of SIDES) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / LUGS) * Math.PI * 2;
      const round = (geometry: THREE.BufferGeometry, x: number, r: number, turn = 0) =>
        k.add(geometry, LUG, "rubber", at(0, 0, 0, 0, 1, a).multiply(at(s * x, r * R, 0, turn)));
      round(box(TYRE_WIDTH * 0.24, 0.05, 0.11), TYRE_WIDTH * 0.13, 0.965, s * 0.35);
      round(box(TYRE_WIDTH * 0.2, 0.055, 0.085), TYRE_WIDTH * 0.37, 0.95);
      round(box(0.035, 0.12, 0.085), half * 0.97, 0.86);
    }
  }
  for (const s of SIDES) {
    const flat = (y: number) => at(s * half * y, 0, 0, 0, 1, 0, -s * side);
    // Dark ring that clamps the tyre, with its bolts
    k.add(new THREE.TorusGeometry(R * 0.6, 0.026, 6, 30), TRIM, "satin", at(s * half * 0.93, 0, 0, side));
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      k.add(cyl(0.011, 0.011, 0.02, 6), STEEL, "chrome", at(s * half * 1.06, Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, 0, 1, 0, side));
    }
    // Rim in the colour of the car: lip, deep dish, six spokes
    k.add(new THREE.CylinderGeometry(R * 0.57, R * 0.5, half * 0.5, 30, 1, true), BODY, "paint", flat(0.68));
    k.add(cyl(R * 0.52, R * 0.52, 0.02, 30), VOID, "plastic", flat(0.34));
    k.add(new THREE.TorusGeometry(R * 0.545, 0.014, 6, 30), BODY, "paint", at(s * half * 0.93, 0, 0, side));
    for (let i = 0; i < 6; i++) {
      const spoke = plate([[-0.036, R * 0.2], [0.036, R * 0.2], [0.05, R * 0.53], [-0.05, R * 0.53]], 0.05, 0.01);
      k.add(spoke, BODY, "paint", at(0, 0, 0, 0, 1, (i / 6) * Math.PI * 2).multiply(at(s * (half * 0.78 - 0.025), 0, 0, s * side)));
    }
    k.add(cyl(R * 0.2, R * 0.25, 0.05, 12), BODY, "paint", flat(0.84));
    k.add(cyl(R * 0.1, R * 0.13, 0.06, 6), IRON, "steel", flat(0.98));
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      k.add(cyl(0.013, 0.013, 0.02, 6), STEEL, "chrome", at(s * half * 0.98, Math.cos(a) * R * 0.17, Math.sin(a) * R * 0.17, 0, 1, 0, side));
    }
  }
  return k.build();
}

/** Where the arms are bolted to the frame, and where they reach the hub */
export const ARM = { from: 0.3, to: 0.6 };
/** Top of the spring, and its foot when the wheel is at rest */
export const SPRING = { top: [0.42, 0.31] as Vec2, foot: [0.47, AXLE_Y - 0.06] as Vec2 };

/** Both wishbones, the drive shaft and the hub of one wheel, drawn around its axle. s: 1 = left */
export function armGeometry(s: number) {
  const k = new Kit();
  for (const [y, wide, r] of [[-0.09, 0.19, 0.024], [0.1, 0.14, 0.019]]) {
    for (const z of SIDES) k.add(rod([s * ARM.from, y, z * wide], [s * ARM.to, y, z * 0.02], r, 8), IRON, "steel");
    k.add(blob(r * 1.7, 1), STEEL, "chrome", at(s * ARM.to, y, 0));
  }
  k.add(box(0.1, 0.025, 0.12), IRON, "steel", at(s * 0.5, -0.09, 0));
  k.add(rod([s * 0.1, 0, 0], [s * 0.66, 0, 0], 0.028, 8), IRON, "steel");
  // Rubber boot over the joint
  for (let i = 0; i < 3; i++) k.add(cyl(0.05 - i * 0.007, 0.05 - i * 0.007, 0.018, 10), VOID, "rubber", at(s * (0.56 - i * 0.024), 0, 0, 0, 1, 0, Math.PI / 2));
  k.add(plate([[-0.05, -0.12], [0.05, -0.12], [0.06, 0], [0.04, 0.13], [-0.04, 0.13], [-0.06, 0]], 0.07, 0.012), IRON, "steel", at(s * 0.615 - 0.035, 0, 0, Math.PI / 2));
  return k.build();
}

class Coil extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2 * 5.5;
    return target.set(Math.cos(a) * 0.062, 0.1 + t * 0.78, Math.sin(a) * 0.062);
  }
}

/** Spring and damper, one metre tall: stretched to fit */
export function springGeometry() {
  const k = new Kit();
  k.add(new THREE.TubeGeometry(new Coil(), 72, 0.013, 5), C.coral, "satin", undefined, 2);
  k.add(cyl(0.022, 0.022, 0.62, 8), STEEL, "chrome", at(0, 0.32, 0));
  k.add(cyl(0.036, 0.036, 0.45, 8), TRIM, "satin", at(0, 0.76, 0));
  for (const y of [0.1, 0.89]) k.add(cyl(0.078, 0.078, 0.03, 12), IRON, "steel", at(0, y, 0));
  return k.build();
}

/* ---------- Body ---------- */

/** Half outlines from the floor up: floor, sill, wall, widest point, shoulder */
const MIDDLE: Vec2[] = [[0.5, 0], [0.63, 0.1], [0.65, 0.28], [0.675, 0.48], [0.61, 0.62]];
/** Around the wheels the body is cut away */
const well = (wide: number, y: number, shoulder: number, top: number): Vec2[] => [[0.3, 0], [0.35, 0.06], [0.37, 0.3], [wide, y], [shoulder, top]];

const FRONT = [
  { z: -0.76, half: well(0.668, 0.44, 0.61, 0.62) },
  { z: -0.5, half: well(0.673, 0.46, 0.61, 0.62) },
  { z: -0.42, half: MIDDLE },
  { z: 0.42, half: MIDDLE },
  { z: 0.5, half: well(0.673, 0.46, 0.61, 0.62) },
  { z: 1.16, half: well(0.645, 0.42, 0.565, 0.55) },
  { z: 1.38, half: well(0.58, 0.37, 0.5, 0.47) },
];
const BED = [
  { z: -1.47, half: well(0.59, 0.36, 0.57, 0.41) },
  { z: -1.4, half: well(0.655, 0.38, 0.63, 0.43) },
  { z: -0.76, half: well(0.668, 0.4, 0.645, 0.43) },
];

/** The greenhouse: [half width, height] of its lower and upper edge */
const BELT: Vec2 = [0.605, 0.612];
const ROOF: Vec2 = [0.475, 1.1];
const SCREEN = { foot: 0.49, head: 0.07 };
const BACK = { foot: -0.8, head: -0.72 };
const SKIN = 0.035;

const WINDOWS: Vec2[][] = [
  [[0.315, 0.09], [0.055, 0.415], [-0.15, 0.415], [-0.15, 0.09]],
  [[-0.25, 0.09], [-0.25, 0.415], [-0.6, 0.415], [-0.665, 0.09]],
];

/** Two bonnet planes: from the windscreen down to the lip above the lights. [z, y] */
const SLOPE: Vec2[] = [[0.5, 0.642], [1.16, 0.572], [1.375, 0.494]];
/** Something lying on the bonnet, drawn in (forward, left) */
const onSlope = (i: number) => onto([0, SLOPE[i][1], SLOPE[i][0]], [0, SLOPE[i + 1][1] - SLOPE[i][1], SLOPE[i + 1][0] - SLOPE[i][0]], [1, 0, 0]);

/** Everything welded to the car: bends in a crash, never comes off */
let shell: THREE.BufferGeometry | undefined;
/** The car and its ghost start from the same one */
export const shellGeometry = () => (shell ??= buildShell()).clone();

function buildShell() {
  const k = new Kit();
  // Frame, bolts and rubber: moved by a crash, but they keep their shape
  const stiff = new Kit();
  // Tub: dark below, painted along the shoulder
  for (const part of [FRONT, BED]) {
    k.add(hull(part, 0, 3), PLASTIC, "plastic", undefined, 0.4);
    k.add(hull(part, 3, 5), BODY, "paint", undefined, 0.4);
  }

  // Glass first, then the painted frame around it
  k.add(hull([
    { z: BACK.head - 0.02, half: [[0.575, 0.6], [0.445, 1.08]] },
    { z: SCREEN.head - 0.03, half: [[0.575, 0.6], [0.445, 1.08]] },
    { z: SCREEN.foot - 0.05, half: [[0.575, 0.6], [0.57, 0.62]] },
  ], 0, 2), "#16232b", "glass", undefined, 0.4);
  for (const s of SIDES) {
    const wall = flank(s, BELT, ROOF).multiply(at(0, 0, -SKIN));
    k.add(plate(facing(s, [[SCREEN.foot, 0], [SCREEN.head, 0.505], [BACK.head, 0.505], [BACK.foot, 0]]), SKIN, 0.008, WINDOWS.map((w) => facing(s, w))), BODY, "paint", wall);
    for (const w of WINDOWS) k.add(plate(facing(s, grow(w, 0.022)), 0.016, 0.005, [facing(s, grow(w, -0.012))]), PLASTIC, "plastic", wall.clone().multiply(at(0, 0, SKIN - 0.006)));
  }
  const screen = onto([0, BELT[1], SCREEN.foot], [1, 0, 0], [0, ROOF[1] - BELT[1], SCREEN.head - SCREEN.foot]).multiply(at(0, 0, -SKIN));
  const pane: Vec2[] = [[-0.5, 0.1], [0.5, 0.1], [0.4, 0.55], [-0.4, 0.55]];
  k.add(plate([[-0.605, 0], [0.605, 0], [0.475, 0.644], [-0.475, 0.644]], SKIN, 0.008, [pane]), BODY, "paint", screen);
  k.add(plate(grow(pane, 0.024), 0.016, 0.005, [grow(pane, -0.012)]), PLASTIC, "plastic", screen.clone().multiply(at(0, 0, SKIN - 0.006)));
  k.add(plate([[-0.54, 0.005], [0.54, 0.005], [0.52, 0.07], [-0.52, 0.07]], 0.014, 0.005), PLASTIC, "plastic", screen.clone().multiply(at(0, 0, SKIN - 0.004)));
  for (const x of [-0.12, 0.3]) {
    stiff.add(rod([x, 0.07, SKIN + 0.014], [x - 0.24, 0.3, SKIN - 0.004], 0.008, 5), VOID, "plastic", screen);
    stiff.add(cyl(0.02, 0.02, 0.03, 8), VOID, "plastic", screen.clone().multiply(at(x, 0.07, SKIN + 0.01, 0, 1, Math.PI / 2)));
  }
  const rear = onto([0, BELT[1], BACK.foot], [-1, 0, 0], [0, ROOF[1] - BELT[1], BACK.head - BACK.foot]).multiply(at(0, 0, -SKIN));
  const hatch: Vec2[] = [[-0.45, 0.09], [0.45, 0.09], [0.37, 0.41], [-0.37, 0.41]];
  k.add(plate([[-0.605, -0.18], [0.605, -0.18], [0.605, 0], [0.475, 0.494], [-0.475, 0.494], [-0.605, 0]], SKIN, 0.008, [hatch]), BODY, "paint", rear);
  k.add(plate(grow(hatch, 0.022), 0.016, 0.005, [grow(hatch, -0.012)]), PLASTIC, "plastic", rear.clone().multiply(at(0, 0, SKIN - 0.006)));

  // Roof with a dark hatch in it
  const top = onto([0, ROOF[1] - 0.025, 0], [1, 0, 0], [0, 0, -1]);
  k.add(plate([[-0.44, -0.085], [0.44, -0.085], [0.478, -0.05], [0.478, 0.7], [0.44, 0.735], [-0.44, 0.735], [-0.478, 0.7], [-0.478, -0.05]], 0.05, 0.012), BODY, "paint", top);
  const lid: Vec2[] = [[-0.3, 0.12], [0.3, 0.12], [0.33, 0.15], [0.33, 0.57], [0.3, 0.6], [-0.3, 0.6], [-0.33, 0.57], [-0.33, 0.15]];
  k.add(plate(lid, 0.066, 0.01), PLASTIC, "plastic", top);
  stiff.add(plate([[-0.26, 0.17], [0.26, 0.17], [0.26, 0.55], [-0.26, 0.55]], 0.071, 0.004), "#16232b", "glass", top);

  for (const s of SIDES) {
    // Doors: painted plates over the dark tub, so every shut line is a real gap
    const wall = flank(s, MIDDLE[1], MIDDLE[3]);
    const doors: Vec2[][] = [
      [[0.36, 0.035], [0.43, 0.14], [0.45, 0.375], [-0.165, 0.375], [-0.165, 0.035]],
      [[-0.185, 0.035], [-0.4, 0.035], [-0.47, 0.13], [-0.6, 0.29], [-0.72, 0.375], [-0.185, 0.375]],
    ];
    for (const d of doors) k.add(plate(facing(s, d), 0.024, 0.008), BODY, "paint", wall);
    for (const z of [-0.09, -0.56]) {
      k.add(plate(facing(s, [[z - 0.07, 0.29], [z + 0.07, 0.29], [z + 0.07, 0.335], [z - 0.07, 0.335]]), 0.03, 0.004), VOID, "plastic", wall);
      k.add(plate(facing(s, [[z - 0.055, 0.318], [z + 0.06, 0.318], [z + 0.06, 0.342], [z - 0.055, 0.342]]), 0.044, 0.006), TRIM, "satin", wall);
    }
    for (const z of [0.415, -0.2]) for (const y of [0.1, 0.27]) stiff.add(cyl(0.013, 0.013, 0.06, 8), PLASTIC, "plastic", wall.clone().multiply(at(-s * z, y, 0.022)));
    // Vent and indicator ahead of the door
    for (let i = 0; i < 3; i++) stiff.add(box(0.012, 0.018, 0.13), VOID, "plastic", at(s * (0.647 - i * 0.012), 0.53 + i * 0.026, 0.62, 0, 1, 0, s * 0.44));
    k.add(box(0.03, 0.035, 0.09), "#ff8a1f", "glass", at(s * 0.61, 0.47, 1.2, -s * 0.1));

    // Step: a thick dark sill with grip on it
    const section: Vec2[] = [[0.58, 0.08], [0.69, 0.08], [0.8, 0], [0.8, -0.075], [0.75, -0.12], [0.58, -0.09]];
    k.add(plate(section.map(([x, y]) => [s * x, y]), 0.86, 0.014), PLASTIC, "plastic", at(0, 0, -0.43));
    for (const z of [-0.24, 0, 0.24]) stiff.add(plate([[-0.09, -0.045], [0.09, -0.045], [0.09, 0.045], [-0.09, 0.045]], 0.014, 0.005), IRON, "steel", onto([s * 0.748, 0.036, z], [0, 0, -s], [-s * 0.11, 0.08, 0]));

    // Walls of the bed
    const wallOut = onto([s * 0.575, 0.42, 0], [0, 0, -s], [-s * 0.06, 1, 0]);
    k.add(plate(facing(s, [[-0.77, 0], [-1.47, 0], [-1.45, 0.16], [-1.41, 0.195], [-0.77, 0.195]]), 0.075, 0.014), BODY, "paint", wallOut);
    k.add(beam([s * 0.6, 0.625, -0.78], [s * 0.6, 0.625, -1.42], 0.06, 0.03), PLASTIC, "plastic");
    // Lights at the back sit in dark corners
    k.add(plate([[-0.085, -0.065], [0.085, -0.065], [0.085, 0.065], [-0.085, 0.065]], 0.02, 0.008), PLASTIC, "plastic", at(s * 0.475, 0.525, -1.474, Math.PI));
  }
  // Bed: floor with ribs, tailgate
  stiff.add(box(1.12, 0.02, 0.66), VOID, "plastic", at(0, 0.436, -1.1));
  for (let i = -3; i <= 3; i++) stiff.add(box(0.05, 0.014, 0.62), TRIM, "plastic", at(i * 0.155, 0.45, -1.1));
  k.add(plate([[-0.59, 0], [0.59, 0], [0.575, 0.18], [0.555, 0.2], [-0.555, 0.2], [-0.575, 0.18]], 0.07, 0.014), BODY, "paint", onto([0, 0.42, -1.405], [-1, 0, 0], [0, 1, 0.04]));
  k.add(box(0.2, 0.03, 0.02), PLASTIC, "plastic", at(0, 0.6, -1.475));

  // Engine bay, seen once the bonnet is up: what stands out has its place inside the scoop
  const bay = onSlope(0);
  stiff.add(new RoundedBoxGeometry(0.34, 0.24, 0.06, 2, 0.02), C.coral, "satin", bay.clone().multiply(at(0.33, 0, 0.012)));
  for (let i = -2; i <= 2; i++) stiff.add(box(0.3, 0.014, 0.012), IRON, "steel", bay.clone().multiply(at(0.33, i * 0.042, 0.046)));
  for (const s of SIDES) stiff.add(rod([0.12, s * 0.3, -0.006], [0.58, s * 0.24, -0.006], 0.016, 8), IRON, "steel", bay);
  stiff.add(plate([[0.2, 0.3], [0.42, 0.3], [0.42, 0.42], [0.2, 0.42]], 0.01, 0.003), TRIM, "satin", bay.clone().multiply(at(0, 0, -0.012)));
  k.add(plate([[0.04, -0.46], [0.6, -0.43], [0.6, 0.43], [0.04, 0.46]], 0.012, 0.004), VOID, "plastic", onSlope(0).multiply(at(0, 0, -0.022)));

  // Face: a dark mask for the lights, with an intake below
  const face = at(0, 0, 1.37);
  k.add(plate([[-0.5, 0.17], [0.5, 0.17], [0.57, 0.25], [0.57, 0.38], [0.5, 0.455], [-0.5, 0.455], [-0.57, 0.38], [-0.57, 0.25]], 0.06, 0.016), PLASTIC, "plastic", face);
  k.add(plate([[-0.51, 0.27], [0.51, 0.27], [0.525, 0.29], [0.525, 0.385], [0.51, 0.405], [-0.51, 0.405], [-0.525, 0.385], [-0.525, 0.29]], 0.066, 0.006), VOID, "plastic", face);
  for (let i = -4; i <= 4; i++) stiff.add(box(0.06, 0.045, 0.012), VOID, "plastic", at(i * 0.095, 0.222, 1.43));
  k.add(beam([-0.5, 0.425, 1.435], [0.5, 0.425, 1.435], 0.05, 0.03), PLASTIC, "plastic");

  // Below: skid plate, frame rails, gearbox, tank
  stiff.add(plate([[0, -0.2], [0.75, -0.26], [0.75, 0.26], [0, 0.2]], 0.02, 0.006), STEEL, "steel", onto([0, -0.02, 1.42], [0, -0.16, -0.75], [-1, 0, 0]));
  for (const s of SIDES) stiff.add(beam([s * 0.27, -0.06, 1.35], [s * 0.27, -0.06, -1.4], 0.07, 0.1), IRON, "steel");
  for (const z of [1.05, -1.05]) {
    stiff.add(new RoundedBoxGeometry(0.3, 0.2, 0.26, 2, 0.05), IRON, "steel", at(0, AXLE_Y + 0.04, z));
    // Towers the springs lean on
    for (const s of SIDES) stiff.add(box(0.2, 0.06, 0.2), PLASTIC, "plastic", at(s * 0.42, 0.33, z));
  }
  stiff.add(rod([0, AXLE_Y + 0.05, -1.0], [0, -0.08, 0.95], 0.03, 8), IRON, "steel");
  stiff.add(new RoundedBoxGeometry(0.6, 0.16, 0.6, 2, 0.04), TRIM, "plastic", at(0, -0.06, -0.3));

  // Cage: along the roof, then down to the tail
  for (const s of SIDES) {
    const [a, b, c]: Vec3[] = [[s * 0.462, 1.14, 0.1], [s * 0.462, 1.14, -0.74], [s * 0.545, 0.64, -1.4]];
    k.add(beam(a, b, 0.08, 0.065), PLASTIC, "plastic").add(beam(b, c, 0.075, 0.075), PLASTIC, "plastic");
    k.add(blob(0.052, 1), PLASTIC, "plastic", at(...b));
    for (const z of [-0.02, -0.33, -0.64]) stiff.add(plate([[-0.055, -0.045], [0.055, -0.045], [0.055, 0.045], [-0.055, 0.045]], 0.1, 0.012), TRIM, "satin", onto([s * 0.462, 1.09, z], [0, 0, -s], [s, 0, 0]));
    // From the belt line to the bend, so it stands on something
    k.add(beam([s * 0.585, 0.63, -0.82], [s * 0.49, 1.06, -0.82], 0.05, 0.05), PLASTIC, "plastic");
    stiff.add(plate([[-0.06, -0.05], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]], 0.04, 0.01), TRIM, "satin", onto([s * 0.555, 0.63, -1.39], [1, 0, 0], [0, 0, -1]));
  }
  k.add(beam([-0.46, 1.14, -0.74], [0.46, 1.14, -0.74], 0.07, 0.06), PLASTIC, "plastic");
  k.add(beam([-0.5, 0.9, -1.056], [0.5, 0.9, -1.056], 0.05, 0.045), PLASTIC, "plastic");
  // Light bar
  k.add(beam([-0.44, 1.16, 0.05], [0.44, 1.16, 0.05], 0.07, 0.05), PLASTIC, "plastic");
  for (let i = 0; i < 4; i++) k.add(plate([[-0.075, -0.035], [-0.055, -0.055], [0.055, -0.055], [0.075, -0.035], [0.075, 0.035], [0.055, 0.055], [-0.055, 0.055], [-0.075, 0.035]], 0.11, 0.012), PLASTIC, "plastic", at((i - 1.5) * 0.205, 1.215, 0.02));
  // Exhaust
  for (const x of [-0.36, -0.27]) {
    stiff.add(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 14, 1, true), STEEL, "chrome", at(x, -0.07, -1.62, 0, 1, Math.PI / 2));
    stiff.add(cyl(0.031, 0.031, 0.02, 14), VOID, "plastic", at(x, -0.07, -1.68, 0, 1, Math.PI / 2));
  }
  return k.build(0.18, stiff);
}

/** Pivot at the windscreen, so it can fly up */
export const HINGE = new THREE.Vector3(0, SLOPE[0][1], SLOPE[0][0]);

export function bonnetGeometry() {
  const k = new Kit();
  const home = at(-HINGE.x, -HINGE.y, -HINGE.z);
  const [long, lip] = [0, 1].map((i) => home.clone().multiply(onSlope(i)));
  k.add(plate([[0.012, -0.565], [0.664, -0.52], [0.664, 0.52], [0.012, 0.565]], 0.03, 0.009), BODY, "paint", long);
  k.add(plate([[-0.006, -0.52], [0.222, -0.452], [0.222, 0.452], [-0.006, 0.52]], 0.03, 0.009), BODY, "paint", lip);
  // Dark scoop in the middle, open to the front
  k.add(plate([[0.1, -0.13], [0.19, -0.215], [0.47, -0.195], [0.56, -0.12], [0.56, 0.12], [0.47, 0.195], [0.19, 0.215], [0.1, 0.13]], 0.062, 0.018), PLASTIC, "plastic", long);
  k.add(plate([[0.2, -0.13], [0.46, -0.115], [0.46, 0.115], [0.2, 0.13]], 0.088, 0.016), TRIM, "plastic", long);
  k.add(box(0.012, 0.19, 0.02), VOID, "plastic", long.clone().multiply(at(0.458, 0, 0.072)));
  for (const s of SIDES) {
    // Slots that let the heat out
    for (let i = 0; i < 5; i++) {
      k.add(plate([[-0.026, -0.058], [0.026, -0.058], [0.026, 0.058], [-0.026, 0.058]], 0.012, 0.004), PLASTIC, "plastic", long.clone().multiply(at(0.13 + i * 0.09, s * (0.395 - i * 0.008), 0.024, 0, 1, 0, s * 0.28)));
      k.add(box(0.02, 0.092, 0.004), VOID, "plastic", long.clone().multiply(at(0.13 + i * 0.09, s * (0.395 - i * 0.008), 0.037, 0, 1, 0, s * 0.28)));
    }
    k.add(new RoundedBoxGeometry(0.09, 0.035, 0.03, 2, 0.01), PLASTIC, "plastic", lip.clone().multiply(at(0.17, s * 0.36, 0.035)));
  }
  return k.build(0.17);
}

/* ---------- Things that can fly off ---------- */

export interface PartPlan {
  name: string;
  mass: number;
  build: (k: Kit) => void;
  /** Lies loose in the bed: any hard knock throws it out */
  cargo?: boolean;
  /** Sign that shines on every side of it */
  sign?: "code" | "coffee" | "power";
}

/** Angular flare over a wheel. On the side of the bumper it ends higher up */
function flare(s: number, z: number) {
  const f = Math.sign(z);
  const y0 = -0.05;
  const outer: Vec2[] = [[-0.69, -0.07], [-0.665, 0.1], [-0.45, 0.45], [-0.35, 0.525], [0.33, 0.525], [0.46, 0.44], [0.6, 0.235]];
  const inner: Vec2[] = [[0.49, 0.21], [0.38, 0.36], [0.27, 0.42], [-0.28, 0.42], [-0.36, 0.365], [-0.545, 0.075], [-0.565, -0.07]];
  const lean = new THREE.Matrix4().set(1, 0, 0, 0, -s * 0.2, 1, 0, 0.57 * 0.2, 0, 0, 1, 0, 0, 0, 0, 1);
  const wall = lean.multiply(onto([s * 0.57, y0, z], [0, 0, -s], [0, 1, 0]));
  return (k: Kit) => {
    k.add(plate(facing(s, [...outer, ...inner].map(([a, y]) => [a * f, y])), 0.36, 0.035), PLASTIC, "plastic", wall);
    for (const [a, y] of [[-0.6, 0.06], [-0.47, 0.3], [-0.31, 0.46], [0, 0.472], [0.3, 0.46], [0.47, 0.3]]) k.add(cyl(0.014, 0.014, 0.02, 6), IRON, "steel", wall.clone().multiply(at(-s * a * f, y, 0.36, 0, 1, Math.PI / 2)));
  };
}

/** Bumper seen from above; f: 1 = front, -1 = back */
const seenFromAbove = (f: number, points: Vec2[], y: number) => [points.map(([x, z]) => [x, -f * z] as Vec2), onto([0, y, 0], [1, 0, 0], [0, 0, -1])] as const;

const CUBE = 0.24;
const cube = (name: string, sign: PartPlan["sign"], x: number, z: number, turn: number): PartPlan => ({ name, sign, mass: 6, cargo: true, build: (k) => {
  const [h, c] = [CUBE / 2, 0.03];
  const m = at(x, 0.457 + h, z, turn);
  k.add(plate([[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]], CUBE, 0.028), TRIM, "satin", m.clone().multiply(at(0, 0, -h)));
  for (const a of SIDES) for (const b of SIDES) k.add(box(0.05, CUBE + 0.012, 0.05), PLASTIC, "plastic", m.clone().multiply(at(a * (h - 0.02), 0, b * (h - 0.02))));
} });

export const PARTS: PartPlan[] = [
  { name: "front bumper", mass: 40, build: (k) => {
    const [main, low] = [seenFromAbove(1, [[-0.94, 1.5], [-0.9, 1.6], [-0.56, 1.74], [0.56, 1.74], [0.9, 1.6], [0.94, 1.5], [0.56, 1.41], [-0.56, 1.41]], 0), seenFromAbove(1, [[-0.6, 1.42], [-0.5, 1.68], [0.5, 1.68], [0.6, 1.42]], -0.1)];
    k.add(plate(main[0], 0.175, 0.035), PLASTIC, "plastic", main[1]);
    k.add(plate(low[0], 0.12, 0.03), TRIM, "plastic", low[1]);
    // Corner plates, winch, hooks
    for (const s of SIDES) {
      k.add(plate([[-0.14, -0.045], [0.14, -0.045], [0.12, 0.045], [-0.12, 0.045]], 0.02, 0.008), TRIM, "satin", onto([s * 0.73, 0.088, 1.665], [1, 0, -s * 0.41], [0, 1, 0]));
      k.add(new THREE.TorusGeometry(0.045, 0.016, 7, 14), C.coral, "satin", at(s * 0.42, -0.045, 1.72, Math.PI / 2));
    }
    k.add(plate([[-0.33, 0], [0.33, 0], [0.3, 0.06], [-0.3, 0.06]], 0.1, 0.012), TRIM, "satin", at(0, 0.17, 1.52));
    k.add(cyl(0.03, 0.03, 0.4, 14), IRON, "steel", at(0, 0.215, 1.6, 0, 1, 0, Math.PI / 2));
  } },
  { name: "back bumper", mass: 26, build: (k) => {
    const [main, low] = [seenFromAbove(-1, [[-0.93, 1.5], [-0.89, 1.58], [-0.6, 1.68], [0.6, 1.68], [0.89, 1.58], [0.93, 1.5], [0.56, 1.41], [-0.56, 1.41]], 0.04), seenFromAbove(-1, [[-0.56, 1.42], [-0.46, 1.62], [0.46, 1.62], [0.56, 1.42]], -0.06)];
    k.add(plate(main[0], 0.18, 0.035), PLASTIC, "plastic", main[1]);
    k.add(plate(low[0], 0.12, 0.03), TRIM, "plastic", low[1]);
    // Slotted plate in the middle
    k.add(plate([[-0.37, 0.065], [0.37, 0.065], [0.35, 0.195], [-0.35, 0.195]], 0.012, 0.004), VOID, "plastic", at(0, 0, -1.676, Math.PI));
    for (let i = -4; i <= 4; i++) k.add(plate([[-0.018, 0.075], [0.018, 0.075], [0.018, 0.185], [-0.018, 0.185]], 0.03, 0.008), STEEL, "satin", at(i * 0.076, 0, -1.67, Math.PI));
    k.add(rod([0, -0.02, -1.6], [0, -0.02, -1.76], 0.03, 8), IRON, "steel");
    k.add(blob(0.045, 2), STEEL, "chrome", at(0, 0.025, -1.76));
  } },
  ...WHEELS.map(([x, z]): PartPlan => ({ name: `${z > 0 ? "front" : "back"} ${x > 0 ? "left" : "right"} wheel arch`, mass: 5, build: flare(Math.sign(x), z) })),
  ...SIDES.map((s): PartPlan => ({ name: s > 0 ? "left mirror" : "right mirror", mass: 2, build: (k) => {
    k.add(beam([s * 0.6, 0.68, 0.37], [s * 0.76, 0.72, 0.36], 0.05, 0.035), PLASTIC, "plastic");
    k.add(plate([[-0.08, -0.06], [0.06, -0.06], [0.085, -0.02], [0.085, 0.05], [0.05, 0.085], [-0.08, 0.085]].map(([a, y]): Vec2 => [a * s, y]), 0.1, 0.022), PLASTIC, "plastic", at(s * 0.83, 0.74, 0.31));
    k.add(plate([[-0.055, -0.04], [0.055, -0.04], [0.06, 0.055], [-0.055, 0.06]].map(([a, y]): Vec2 => [a * s, y]), 0.006, 0.002), "#dfe8ee", "chrome", at(s * 0.83, 0.74, 0.306));
  } })),
  { name: "suitcase", mass: 14, cargo: true, build: (k) => {
    const m = at(...SUITCASE);
    const put = (x: number, y: number, z: number) => m.clone().multiply(at(x, y, z));
    k.add(new RoundedBoxGeometry(0.56, 0.36, 0.17, 3, 0.03), C.wood, "satin", m);
    for (const x of [-0.17, 0.17]) k.add(box(0.045, 0.37, 0.18), "#4a2c1d", "cloth", put(x, 0, 0));
    for (const x of SIDES) for (const y of SIDES) k.add(new RoundedBoxGeometry(0.07, 0.07, 0.178, 2, 0.015), C.woodLight, "satin", put(x * 0.25, y * 0.15, 0));
    k.add(beam([SUITCASE[0] - 0.07, SUITCASE[1] + 0.2, SUITCASE[2]], [SUITCASE[0] + 0.07, SUITCASE[1] + 0.2, SUITCASE[2]], 0.03, 0.02), "#4a2c1d", "cloth");
    for (const x of [-0.17, 0.17]) k.add(box(0.05, 0.035, 0.012), STEEL, "chrome", put(x, 0.11, -0.092));
  } },
  { name: "fuel can", mass: 9, cargo: true, build: (k) => {
    k.add(new RoundedBoxGeometry(0.2, 0.34, 0.17, 3, 0.03), C.teal, "satin", at(-0.42, 0.63, -0.9));
    k.add(cyl(0.028, 0.028, 0.05, 10), PLASTIC, "plastic", at(-0.47, 0.82, -0.9));
    k.add(beam([-0.42, 0.825, -0.9], [-0.34, 0.825, -0.9], 0.03, 0.02), C.teal, "satin");
    for (const a of SIDES) k.add(box(0.2, 0.022, 0.012), "#0e5a62", "satin", at(-0.42, 0.63, -0.988, 0, 1, 0, a * 0.95));
  } },
  cube("code cube", "code", -0.32, -1.22, 0.1),
  cube("coffee cube", "coffee", 0, -1.2, -0.16),
  cube("power cube", "power", 0.32, -1.23, 0.06),
];

/** Middle of the suitcase, for what the X-ray finds in it */
export const SUITCASE: Vec3 = [0.12, 0.64, -0.9];

/** The faces of a glowing cube, around its own middle */
export function cubeFaces() {
  const list = new Batch();
  const pane = () => new THREE.PlaneGeometry(CUBE * 0.72, CUBE * 0.72);
  const out = CUBE / 2 + 0.002;
  const faces = [at(0, 0, out), at(0, 0, -out, Math.PI), at(out, 0, 0, Math.PI / 2), at(-out, 0, 0, -Math.PI / 2), at(0, out, 0, Math.PI, 1, -Math.PI / 2)];
  const uv: number[] = [];
  for (const m of faces) {
    list.add(pane(), "#fff", m);
    // Corners in the order the triangles use them
    uv.push(0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1);
  }
  const g = list.merged()[0];
  for (const name of ["color", "skin", "edge"]) g.deleteAttribute(name);
  return g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}

/** One side of the light band: a long lamp next to the middle and a square one outside */
export function headlampGeometry(s: number) {
  const b = new Batch();
  b.add(plate([[-0.155, -0.036], [0.155, -0.036], [0.155, 0.036], [-0.155, 0.036]], 0.02, 0.006), "#ffffff", at(-s * 0.105, 0, 0));
  b.add(plate([[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]], 0.026, 0.008), "#ffffff", at(s * 0.16, 0, 0));
  return bare(b);
}

/** The four lamps on the roof */
export function roofLampGeometry() {
  const b = new Batch();
  for (let i = 0; i < 4; i++) b.add(plate([[-0.055, -0.034], [0.055, -0.034], [0.055, 0.034], [-0.055, 0.034]], 0.014, 0.005), "#ffffff", at((i - 1.5) * 0.205, 0, 0));
  return bare(b);
}

export const tailLampGeometry = () => plate([[-0.06, -0.042], [0.06, -0.042], [0.06, 0.042], [-0.06, 0.042]], 0.022, 0.008).rotateY(Math.PI);

function bare(b: Batch) {
  const g = b.merged()[0];
  for (const name of ["color", "skin", "edge"]) g.deleteAttribute(name);
  return g;
}

/** The whole car in one piece, for the ghost */
export function silhouette() {
  const b = new Batch();
  b.add(shellGeometry(), "#fff").add(bonnetGeometry(), "#fff", at(HINGE.x, HINGE.y, HINGE.z));
  for (const p of PARTS) {
    if (p.cargo) continue;
    const k = new Kit();
    p.build(k);
    b.add(k.build(), "#fff");
  }
  for (const [x, z] of WHEELS) b.add(wheelGeometry(), "#fff", at(x, AXLE_Y, z));
  return b.merged()[0];
}
