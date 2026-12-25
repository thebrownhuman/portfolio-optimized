// Works out the land on a second thread, starting while the game itself is still downloading:
// a second of plain arithmetic that would otherwise hold up the page
import type { Land } from "./terrain";

function onWorker() {
  return new Promise<Land>((done, failed) => {
    const worker = new Worker(new URL("./land.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Land>) => {
      done(data);
      worker.terminate();
    };
    worker.onerror = () => failed(new Error("No second thread, the land is made on the first one"));
  });
}

export const land = onWorker().catch(async (error) => {
  console.warn(error);
  return (await import("./terrain")).buildLand();
});
