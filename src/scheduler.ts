import { randomBetween } from "./helpers/time";
import { logError } from "./helpers/logger";
import { runAndNotify } from "./services/streakService";
import { store } from "./store";

const timers = new Map<number, NodeJS.Timeout>();

export function unschedule(userId: number) {
  const t = timers.get(userId);
  if (t) clearTimeout(t);
  timers.delete(userId);
}

export function schedule(userId: number, delayMs?: number) {
  unschedule(userId);
  const user = store.get(userId);
  if (!user || !user.enabled) return;

  const base = user.intervalMin * 60_000;
  const delay = delayMs ?? base + randomBetween(0, Math.floor(base * 0.1));

  timers.set(
    userId,
    setTimeout(async () => {
      const u = store.get(userId);
      if (!u || !u.enabled) return;
      await runAndNotify(userId, { manual: false }).catch((e) => logError("scheduler", e));
      schedule(userId);
    }, delay)
  );
}

export function scheduleAll() {
  for (const u of store.all()) {
    if (!u.enabled) continue;
    const due = (u.lastRunAt ?? 0) + u.intervalMin * 60_000 - Date.now();
    schedule(u.id, Math.max(0, due) + randomBetween(5_000, 120_000));
  }
}

export function stopAll() {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
}
