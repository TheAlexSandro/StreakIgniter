export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const randomBetween = (min: number, max: number) =>
  Math.floor(min + Math.random() * (max - min + 1));

export const sleepRandom = (min: number, max: number) => sleep(randomBetween(min, max));

export async function waitUntil(
  cond: () => Promise<boolean>,
  timeoutMs: number,
  stepMs = 300
): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await cond().catch(() => false)) return true;
    await sleep(stepMs);
  }
  return false;
}

export function formatTime(ts?: number): string {
  if (!ts) return "-";
  return new Date(ts).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
