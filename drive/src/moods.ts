import * as THREE from "three";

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
  /** How well sunbeams show in the air */
  rays: number;
  /** Strength of mirror images, of cloud shadows, of lamps and of glow */
  reflect: number; clouds: number; lamps: number; glow: number;
  /** The colour grade of a film: what dark and bright parts of the picture lean towards, 1 1 1 being nothing */
  dark: THREE.Color; bright: THREE.Color;
  /** How bright something must be to glow */
  threshold: number;
}

/** Not a colour of a thing but a factor for each channel */
const tone = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

export const MOODS: Record<"day" | "dusk" | "night" | "dawn", Mood> = {
  day: {
    low: c("#ffd3a3"), high: c("#5fa9d6"), sun: c("#ffd9a6"), sunI: 4.1, from: new THREE.Vector3(-30, 30, 17).normalize(),
    ambient: c("#a99bff"), bounce: c("#ff9d72"), ambientI: 1.15,
    shallow: c("#35c4b5"), deep: c("#0a6a8f"), foam: c("#fff6e6"), rays: 1, reflect: 0.55, clouds: 0.5, lamps: 0, glow: 0.13, threshold: 1.45,
    dark: tone(0.9, 0.99, 1.1), bright: tone(1.05, 1, 0.93),
  },
  dusk: {
    low: c("#ff8f63"), high: c("#5b4a9c"), sun: c("#ff8a4d"), sunI: 3.7, from: new THREE.Vector3(-36, 15, 15).normalize(),
    ambient: c("#8f6cf0"), bounce: c("#ff6a6a"), ambientI: 1.05,
    shallow: c("#d58a86"), deep: c("#43407f"), foam: c("#ffd9c4"), rays: 1.25, reflect: 0.5, clouds: 0.35, lamps: 0.35, glow: 0.18, threshold: 1.15,
    dark: tone(0.95, 0.92, 1.16), bright: tone(1.07, 0.99, 0.88),
  },
  night: {
    low: c("#3c2f7d"), high: c("#070824"), sun: c("#8fa6ff"), sunI: 1.2, from: new THREE.Vector3(-18, 32, 20).normalize(),
    ambient: c("#4a4fd0"), bounce: c("#5a3a9a"), ambientI: 0.85,
    shallow: c("#1f66a8"), deep: c("#0a1448"), foam: c("#a3b8ff"), rays: 1.2, reflect: 0.3, clouds: 0.3, lamps: 1, glow: 0.2, threshold: 1.05,
    dark: tone(0.84, 0.97, 1.2), bright: tone(1.06, 1, 0.9),
  },
  dawn: {
    low: c("#ffc0b0"), high: c("#7f97d8"), sun: c("#ffb286"), sunI: 3.2, from: new THREE.Vector3(-34, 20, 20).normalize(),
    ambient: c("#a58cf5"), bounce: c("#ff8f86"), ambientI: 1.1,
    shallow: c("#7fc4c4"), deep: c("#2f6796"), foam: c("#ffeade"), rays: 1.5, reflect: 0.5, clouds: 0.4, lamps: 0.15, glow: 0.16, threshold: 1.25,
    dark: tone(1, 0.94, 1.1), bright: tone(1.06, 0.99, 0.93),
  },
};

/** When each mood is reached, as a share of the day */
export const HOURS: [number, keyof typeof MOODS][] = [
  [0, "day"], [0.4, "day"], [0.5, "dusk"], [0.55, "dusk"], [0.63, "night"], [0.86, "night"], [0.93, "dawn"], [1, "day"],
];
