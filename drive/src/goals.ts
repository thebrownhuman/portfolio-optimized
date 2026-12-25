// Things to do on the island, and the paint they earn. Kept in the browser between visits.
import { COFFEES, places } from "./layout";
import { C } from "./palette";

export const READABLE = places.filter((p) => p.kind === "career" || p.kind === "project").map((p) => p.id);

export type GoalId = "read" | "coffee" | "strike" | "lap" | "jump" | "legacy" | "name" | "crash" | "treasure" | "light" | "swim" | "bolt" | "whirl" | "snow" | "photo" | "scan" | "hoop" | "dog";

/** of: how many different things it takes, when it is more than one */
export interface Goal { id: GoalId; title: string; hint: string; of?: number }

export const GOALS: Goal[] = [
  { id: "read", title: "Good reader", hint: "Stop at every job and every project", of: READABLE.length },
  { id: "coffee", title: "Fully caffeinated", hint: "Find all the coffees", of: COFFEES.length },
  { id: "strike", title: "Zero open bugs", hint: "Clear the bowling lane in one go" },
  { id: "lap", title: "Full loop", hint: "Drive a lap around the ring road" },
  { id: "jump", title: "Hang time", hint: "Stay in the air for more than a second" },
  { id: "legacy", title: "Rewrite from scratch", hint: "Run into the legacy code" },
  { id: "name", title: "Name dropper", hint: "Knock over every letter of my name" },
  { id: "crash", title: "Crash test", hint: "Wreck the 4x4. R brings a new one" },
  { id: "treasure", title: "Side project", hint: "Wade out to the islet and look around" },
  { id: "light", title: "Night shift", hint: "Visit the lighthouse after dark" },
  { id: "swim", title: "Deep dive", hint: "Find out whether the 4x4 can swim" },
  { id: "bolt", title: "Overclocked", hint: "Wait on top of a dune in a thunderstorm" },
  { id: "whirl", title: "Spin cycle", hint: "Drive into the whirlwind" },
  { id: "snow", title: "Snow day", hint: "Give the snow globe a shake" },
  { id: "photo", title: "Wish you were here", hint: "Take a picture. P stops the world for it" },
  { id: "hoop", title: "Hot deploy", hint: "Jump through the ring of fire behind the ramp. Shift helps" },
  { id: "dog", title: "Good dog", hint: "Say hello to the dog at the camp. It likes it when you stop" },
  { id: "scan", title: "Full body scan", hint: "Get the 4x4 a check-up. The scanner is west of the ring road" },
];

/** metal: how much the paint shines like metal; goals: how many it takes to get it */
export interface Paint { id: string; name: string; hex: string; metal: number; goals: number }

export const PAINTS: Paint[] = [
  { id: "sunflower", name: "Sunflower", hex: C.yellow, metal: 0.12, goals: 0 },
  { id: "lagoon", name: "Lagoon", hex: "#0e9a9c", metal: 0.15, goals: 2 },
  { id: "hibiscus", name: "Hibiscus", hex: "#d8223f", metal: 0.15, goals: 4 },
  { id: "pearl", name: "Pearl", hex: "#f1e8dc", metal: 0.1, goals: 6 },
  { id: "midnight", name: "Midnight", hex: "#27357e", metal: 0.6, goals: 9 },
  { id: "gold", name: "Pure gold", hex: "#ffc04a", metal: 1, goals: GOALS.length },
];

export class Goals {
  private done = new Set<GoalId>();
  private items = new Map<GoalId, Set<string>>();

  constructor(saved: string | null) {
    let data: { done?: unknown; items?: Record<string, unknown> } | null = null;
    try { data = JSON.parse(saved ?? "null"); } catch { /* damaged: start over */ }
    for (const { id } of GOALS) {
      if (Array.isArray(data?.done) && data.done.includes(id)) this.done.add(id);
      const list = data?.items?.[id];
      if (Array.isArray(list)) this.items.set(id, new Set(list.map(String)));
    }
  }

  save() {
    return JSON.stringify({ done: [...this.done], items: Object.fromEntries([...this.items].map(([id, set]) => [id, [...set]])) });
  }

  /** Something happened that counts towards a goal. Returns the goal when that completes it */
  note(id: GoalId, item = ""): Goal | null {
    if (this.done.has(id)) return null;
    const goal = GOALS.find((g) => g.id === id)!;
    if (goal.of) {
      const set = this.items.get(id) ?? new Set();
      this.items.set(id, set.add(item));
      if (set.size < goal.of) return null;
    }
    this.done.add(id);
    return goal;
  }

  has(id: GoalId, item: string) {
    return this.items.get(id)?.has(item) ?? false;
  }

  reached(id: GoalId) {
    return this.done.has(id);
  }

  progress(id: GoalId) {
    return this.items.get(id)?.size ?? 0;
  }

  get count() {
    return this.done.size;
  }

  owns(paint: Paint) {
    return this.count >= paint.goals;
  }
}
