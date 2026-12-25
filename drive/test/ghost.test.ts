import { describe, expect, it } from "vitest";
import { LapTape } from "../src/ghost";

const flat = { x: 0, y: 0, z: 0, w: 1 };
const pose = () => ({ p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } });

/** Drives straight along x for `seconds` at `speed` */
function drive(tape: LapTape, seconds: number, speed: number) {
  for (let i = 0; i <= Math.round(seconds * 60); i++) tape.record(i / 60, { x: (i / 60) * speed, y: 0.7, z: 0 }, flat);
}

describe("lap tape", () => {
  it("plays the kept lap back between its samples", () => {
    const tape = new LapTape(null);
    expect(tape.ready).toBe(false);
    drive(tape, 10, 12);
    tape.keep();
    const out = pose();
    expect(tape.at(5.03, out.p, out.q)).toBe(true);
    expect(out.p.x).toBeCloseTo(60.36, 1);
    expect(out.p.y).toBeCloseTo(0.7);
    expect(tape.at(11, out.p, out.q)).toBe(false);
  });

  it("starts a new recording with every lap and leaves the kept one alone", () => {
    const tape = new LapTape(null);
    drive(tape, 10, 12);
    tape.keep();
    drive(tape, 3, 5);
    const out = pose();
    tape.at(2, out.p, out.q);
    expect(out.p.x).toBeCloseTo(24, 1);
    tape.keep();
    tape.at(2, out.p, out.q);
    expect(out.p.x).toBeCloseTo(10, 1);
  });

  it("says how far behind or ahead you are", () => {
    const tape = new LapTape(null);
    drive(tape, 10, 12);
    tape.keep();
    expect(tape.gap(60, 2, 12, 0, 5.8)).toBeCloseTo(0.8, 1);
    expect(tape.gap(60, 2, 12, 0, 4.5)).toBeCloseTo(-0.5, 1);
    expect(tape.gap(60, 2, -12, 0, 5), "driving the other way round").toBeNull();
    expect(tape.gap(60, 30, 12, 0, 5), "far off the line").toBeNull();
  });

  it("comes back from storage and refuses rubbish", () => {
    const tape = new LapTape(null);
    drive(tape, 10, 12);
    const again = new LapTape(tape.keep());
    const out = pose();
    expect(again.at(5, out.p, out.q)).toBe(true);
    expect(out.p.x).toBeCloseTo(60, 1);
    for (const bad of ["", "{", "[1,2,3]", '["a","b","c","d","e","f","g"]', "null", "[null,null,null,null,null,null,null]"]) expect(new LapTape(bad).ready, bad).toBe(false);
  });

  it("does not record for ever", () => {
    const tape = new LapTape(null);
    drive(tape, 200, 1);
    expect(tape.keep()).toBeNull();
    expect(tape.ready).toBe(false);
  });
});
