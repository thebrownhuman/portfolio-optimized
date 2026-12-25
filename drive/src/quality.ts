// How much to draw. Strong graphics chips get everything; weak ones step down until the game
// runs smoothly.
export interface Level {
  /** Most pixels per CSS pixel */
  ratio: number;
  /** Glow, soft edges, and shade and bounced light in the corners (post.ts) */
  post: boolean; shade: boolean; soft: number;
  /** Share of grass, leaves and rain */
  share: number;
  /** Size of the shadow map, and whether shadows blur with distance */
  shadow: number; penumbra: boolean;
  /** Whether the pond mirrors what stands around it, not only the sky */
  mirror: boolean;
  /** Whether the ground close to the car gets real bumps, stone by stone */
  relief: boolean;
  /** Sunbeams that trees and rocks cut into; without it a few soft cards stand in for them */
  rays: boolean;
}

export const LEVELS: Level[] = [
  { ratio: 2, post: true, shade: true, soft: 1, share: 1, shadow: 3072, penumbra: true, mirror: true, relief: true, rays: true },
  { ratio: 1.5, post: true, shade: true, soft: 1, share: 0.7, shadow: 2048, penumbra: true, mirror: true, relief: true, rays: true },
  { ratio: 1.25, post: true, shade: false, soft: 1, share: 0.5, shadow: 2048, penumbra: false, mirror: false, relief: true, rays: false },
  { ratio: 1, post: true, shade: false, soft: 0, share: 0.35, shadow: 2048, penumbra: false, mirror: false, relief: false, rays: false },
  { ratio: 1, post: false, shade: false, soft: 0, share: 0.25, shadow: 1024, penumbra: false, mirror: false, relief: false, rays: false },
  { ratio: 0.75, post: false, shade: false, soft: 0, share: 0.18, shadow: 1024, penumbra: false, mirror: false, relief: false, rays: false },
];

/** A first guess from the name of the graphics chip */
export function startLevel(chip: string, touch: boolean) {
  if (/swiftshader|llvmpipe|basic render/i.test(chip)) return LEVELS.length - 1;
  if (touch) return 4;
  if (/\buhd\b|hd graphics|iris/i.test(chip)) return 3;
  if (/radeon\(tm\) graphics|vega \d+ graphics|adreno|mali/i.test(chip)) return 2;
  return 0;
}

const FRAMES = 90;
/** Slower than this many ms per frame (about 48 a second) is not smooth */
const SLOW = 21;

/** Longer than this many ms is a pause: a hidden tab, loading. Several in a row are a slow machine */
const PAUSE = 100;
const PAUSES = 3;
/** Browsers let a covered window draw once a second. That says nothing about the machine */
const ASLEEP = 900;

/** Watches frame times and says when to step down */
export class Pace {
  private pauses = 0;
  private sum = 0;
  private frames = 0;
  private before: number | null = null;
  private settled = false;

  constructor(public level: number) {}

  /** Returns true when the level has changed */
  tick(ms: number) {
    if (ms > ASLEEP) {
      this.sum = this.frames = this.pauses = 0;
      return false;
    }
    this.pauses = ms > PAUSE ? this.pauses + 1 : 0;
    if (this.settled || (this.pauses && this.pauses < PAUSES)) return false;
    this.sum += ms;
    if (++this.frames < FRAMES) return false;
    const average = this.sum / this.frames;
    this.sum = this.frames = 0;
    // Drawing less made no difference, so something else sets the pace (a 30 Hz screen, power
    // saving): undo and leave it
    if (this.before !== null && average > SLOW && average > this.before * 0.93) {
      this.level--;
      return (this.settled = true);
    }
    this.before = null;
    if (average <= SLOW || this.level >= LEVELS.length - 1) return false;
    this.before = average;
    this.level++;
    return true;
  }
}

/** Frames that may wait for the graphics chip. More and it falls behind the picture, and the browser
 *  then stops the page for a third of a second to let it catch up */
const WAITING = 2;

/** Keeps the page from handing over frames faster than they can be drawn */
export class Backlog {
  private marks: WebGLSync[] = [];

  constructor(private gl: WebGL2RenderingContext) {}

  /** Whether to leave this frame out */
  get full() {
    const { gl, marks } = this;
    while (marks.length && gl.getSyncParameter(marks[0], gl.SYNC_STATUS) !== gl.UNSIGNALED) gl.deleteSync(marks.shift()!);
    return marks.length >= WAITING;
  }

  /** Call after a frame has been handed over */
  mark() {
    const sync = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.marks.push(sync);
  }
}
