// What the body scanner has to say about the car. No three.js here, so it can be tested in Node.
export interface Patient {
  /** 0 = new, 1 = wreck */
  damage: number;
  /** Names of the parts that came off */
  lost: string[];
  /** Lamps that no longer work */
  lamps: number;
  /** Coffees found, out of how many */
  found: number;
  coffees: number;
}

export interface Report { well: boolean; verdict: string; advice: string; body: string; blood: string }

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export function checkup({ damage, lost, lamps, found, coffees }: Patient): Report {
  const dents = Math.round(damage * 100);
  const well = !dents && !lost.length && !lamps;

  const [verdict, advice] = well ? ["Perfectly healthy", "Come back after a few more jumps."]
    : damage < 0.35 ? ["Just a few bruises", "Take two coffees and drive on."]
    : damage < 0.8 ? ["Several broken bones", "Press R for a new body."]
    : ["Call a mechanic", "Press R for a new body. Please."];

  const findings: string[] = [];
  if (dents) findings.push(`dents ${dents} %`);
  if (lamps) findings.push(`${lamps} lamp${lamps > 1 ? "s" : ""} out`);
  if (lost.length) findings.push(`missing: ${lost.slice(0, 2).join(", ")}${lost.length > 2 ? ` and ${lost.length - 2} more` : ""}`);

  return {
    well, verdict, advice,
    body: well ? "No dents, nothing missing" : capital(findings.join(", ")),
    blood: found === 0 ? "No coffee in the driver" : found >= coffees ? "Blood type: espresso" : `Coffee in the driver: ${Math.round((found / coffees) * 100)} %`,
  };
}
