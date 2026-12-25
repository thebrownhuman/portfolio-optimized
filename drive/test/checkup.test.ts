import { describe, expect, it } from "vitest";
import { checkup, type Patient } from "../src/checkup";

const healthy: Patient = { damage: 0, lost: [], lamps: 0, found: 0, coffees: 10 };

describe("checkup", () => {
  it("has nothing to say about a new car, except about the coffee", () => {
    const report = checkup(healthy);
    expect(report.well).toBe(true);
    expect(report.body).toBe("No dents, nothing missing");
    expect(report.blood).toMatch(/no coffee/i);
  });

  it("gets worse with the dents", () => {
    const verdicts = [0, 0.2, 0.6, 1].map((damage) => checkup({ ...healthy, damage }).verdict);
    expect(new Set(verdicts).size).toBe(4);
    expect(checkup({ ...healthy, damage: 0.2 }).well).toBe(false);
    expect(checkup({ ...healthy, damage: 0.337 }).body).toBe("Dents 34 %");
  });

  it("finds a missing part or a broken lamp on a car without dents", () => {
    expect(checkup({ ...healthy, lost: ["left mirror"] })).toMatchObject({ well: false, body: "Missing: left mirror" });
    expect(checkup({ ...healthy, lamps: 1 }).body).toBe("1 lamp out");
    expect(checkup({ ...healthy, lamps: 2 }).body).toBe("2 lamps out");
  });

  it("keeps a long list of losses short", () => {
    expect(checkup({ ...healthy, damage: 1, lamps: 2, lost: ["roll", "case", "can", "snorkel"] }).body).toBe("Dents 100 %, 2 lamps out, missing: roll, case and 2 more");
    expect(checkup({ ...healthy, lost: ["roll", "case", "can"] }).body).toBe("Missing: roll, case and 1 more");
  });

  it("measures the coffee", () => {
    expect(checkup({ ...healthy, found: 4 }).blood).toBe("Coffee in the driver: 40 %");
    expect(checkup({ ...healthy, found: 10 }).blood).toMatch(/espresso/i);
  });
});
