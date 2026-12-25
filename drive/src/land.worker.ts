import { buildLand } from "./terrain";

const land = buildLand();
const { position, normal, index } = land.shape;
self.postMessage(land, { transfer: [land.field, land.shore, land.noise, land.turbulence, land.lift, position, normal, index].map((a) => a.buffer) });
