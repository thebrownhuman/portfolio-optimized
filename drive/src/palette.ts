import * as THREE from "three";

export const C = {
  ink: "#2d1b33",
  cream: "#fff1d6",
  clay: "#e2915c",
  clayDark: "#d27d4b",
  clayLight: "#eba571",
  sand: "#f7cf94",
  grass: "#8fa84a",
  grassDark: "#76913f",
  road: "#574560",
  roadLine: "#ffe3b0",
  yellow: "#ffbe1a",
  yellowDark: "#e39a00",
  coral: "#ee5a3a",
  pink: "#f4709c",
  pinkLight: "#ff96b5",
  teal: "#17808a",
  tealLight: "#3fb0ac",
  leaf: "#4f8f4a",
  leafLight: "#6fa851",
  wood: "#8a5236",
  woodLight: "#b87748",
  rock: "#a58a94",
  metal: "#c9c3cc",
  black: "#2a2430",
} as const;

const c = (hex: string, gain = 1) => new THREE.Color(hex).multiplyScalar(gain);

/** Everything about the light at one time of day */
export interface Mood {
  /** Sky at the horizon (also the haze) and overhead */
  low: THREE.Color; high: THREE.Color;
  sun: THREE.Color; sunI: number;
  /** Direction towards the sun */
  from: THREE.Vector3;
  /** Light in the shade, and light thrown back by the ground */
  ambient: THREE.Color; bounce: THREE.Color; ambientI: number;
  shallow: THREE.Color; deep: THREE.Color; foam: THREE.Color;
  /** Strength of mirror images, of cloud shadows, of lamps and of glow */
  reflect: number; clouds: number; lamps: number; glow: number;
  /** How bright something must be to glow */
  threshold: number;
}

export const MOODS: Record<"day" | "dusk" | "night" | "dawn", Mood> = {
  day: {
    low: c("#ffd3a3"), high: c("#5fa9d6"), sun: c("#ffd9a6"), sunI: 4.1, from: new THREE.Vector3(-30, 30, 17).normalize(),
    ambient: c("#a99bff"), bounce: c("#ff9d72"), ambientI: 1.15,
    shallow: c("#35c4b5"), deep: c("#0a6a8f"), foam: c("#fff6e6"), reflect: 0.55, clouds: 0.5, lamps: 0, glow: 0.10, threshold: 1.6,
  },
  dusk: {
    low: c("#ff8f63"), high: c("#5b4a9c"), sun: c("#ff8a4d"), sunI: 3.7, from: new THREE.Vector3(-36, 15, 15).normalize(),
    ambient: c("#8f6cf0"), bounce: c("#ff6a6a"), ambientI: 1.05,
    shallow: c("#d58a86"), deep: c("#43407f"), foam: c("#ffd9c4"), reflect: 0.5, clouds: 0.35, lamps: 0.35, glow: 0.16, threshold: 1.2,
  },
  night: {
    low: c("#3c2f7d"), high: c("#070824"), sun: c("#8fa6ff"), sunI: 1.2, from: new THREE.Vector3(-18, 32, 20).normalize(),
    ambient: c("#4a4fd0"), bounce: c("#5a3a9a"), ambientI: 0.85,
    shallow: c("#1f66a8"), deep: c("#0a1448"), foam: c("#a3b8ff"), reflect: 0.3, clouds: 0.3, lamps: 1, glow: 0.18, threshold: 1.05,
  },
  dawn: {
    low: c("#ffc0b0"), high: c("#7f97d8"), sun: c("#ffb286"), sunI: 3.2, from: new THREE.Vector3(-34, 20, 20).normalize(),
    ambient: c("#a58cf5"), bounce: c("#ff8f86"), ambientI: 1.1,
    shallow: c("#7fc4c4"), deep: c("#2f6796"), foam: c("#ffeade"), reflect: 0.5, clouds: 0.4, lamps: 0.15, glow: 0.13, threshold: 1.3,
  },
};

/** When each mood is reached, as a share of the day */
export const HOURS: [number, keyof typeof MOODS][] = [
  [0, "day"], [0.4, "day"], [0.5, "dusk"], [0.55, "dusk"], [0.63, "night"], [0.86, "night"], [0.93, "dawn"], [1, "day"],
];
