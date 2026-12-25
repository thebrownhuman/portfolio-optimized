// Poisson disk sampling after Bridson: spots that look random, yet no two are closer than `gap`
// and no hole is left between them. Plants in a wood stand like that, dice throws do not.
type Spot = [x: number, z: number];

/** Spots in the rectangle from -hx to hx and -hz to hz. tries: how often a new neighbour is looked for */
export function poissonDisk(hx: number, hz: number, gap: number, random: () => number, tries = 24): Spot[] {
  const cell = gap / Math.SQRT2;
  const wide = Math.ceil((2 * hx) / cell);
  const deep = Math.ceil((2 * hz) / cell);
  // A cell is so small that it holds one spot at most
  const cells = new Int32Array(wide * deep).fill(-1);
  const spots: Spot[] = [];
  const open: number[] = [];
  const column = (x: number) => Math.min(wide - 1, Math.floor((x + hx) / cell));
  const row = (z: number) => Math.min(deep - 1, Math.floor((z + hz) / cell));
  const put = (x: number, z: number) => {
    cells[row(z) * wide + column(x)] = spots.length;
    open.push(spots.length);
    spots.push([x, z]);
  };
  const fits = (x: number, z: number) => {
    if (Math.abs(x) > hx || Math.abs(z) > hz) return false;
    const [i, j] = [column(x), row(z)];
    for (let b = Math.max(0, j - 2); b <= Math.min(deep - 1, j + 2); b++) {
      for (let a = Math.max(0, i - 2); a <= Math.min(wide - 1, i + 2); a++) {
        const other = cells[b * wide + a];
        if (other >= 0 && Math.hypot(spots[other][0] - x, spots[other][1] - z) < gap) return false;
      }
    }
    return true;
  };
  put((random() * 2 - 1) * hx, (random() * 2 - 1) * hz);
  while (open.length) {
    const k = Math.floor(random() * open.length);
    const [x, z] = spots[open[k]];
    let found = false;
    for (let t = 0; t < tries && !found; t++) {
      const a = random() * Math.PI * 2;
      const d = gap * (1 + random());
      const [nx, nz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if ((found = fits(nx, nz))) put(nx, nz);
    }
    if (!found) {
      open[k] = open[open.length - 1];
      open.pop();
    }
  }
  return spots;
}
