import { runStreak, type ProgressFn } from "../browser/streakPage";
import { config } from "../config";
import { decrypt } from "../helpers/crypto";
import { errMsg, isAuthError } from "../helpers/errors";
import { log, logError } from "../helpers/logger";
import { Semaphore } from "../helpers/semaphore";
import { escapeHtml } from "../helpers/text";
import { notify, progress } from "../notifier";
import { store } from "../store";
import { connectWithSession } from "../telegram/client";
import { openStreakWebView } from "../telegram/webapp";
import type { StreakResult, UserRecord } from "../types";

const semaphore = new Semaphore(config.maxConcurrent);
const running = new Set<number>();

export const isRunning = (id: number) => running.has(id);

async function execute(
  user: UserRecord,
  onProgress?: ProgressFn,
): Promise<StreakResult> {
  await onProgress?.("🔐 Menghubungkan akun Telegram...");
  const client = await connectWithSession(decrypt(user.sessionEnc));
  let stop: () => void = () => {};
  try {
    await onProgress?.("🌐 Membuka aplikasi streak...");
    const wv = await openStreakWebView(client);
    stop = wv.stop;
    return await runStreak(wv.url, `u${user.id}`, onProgress);
  } finally {
    stop();
    await client.disconnect().catch(() => {});
  }
}

const summarize = (r: StreakResult) =>
  `${r.clicked} diklik, ${r.lit.length} nyala, ${r.requested.length} req, ${r.failed} gagal`;

function nameList(names: string[]): string {
  const MAX = 40;
  const lines = names.slice(0, MAX).map((n) => `• ${escapeHtml(n)}`);
  if (names.length > MAX) lines.push(`• dan ${names.length - MAX} lainnya`);
  return lines.join("\n");
}

function resultMessage(r: StreakResult, manual: boolean): string {
  const parts: string[] = [];
  if (r.lit.length > 0) {
    parts.push(`🔥 <b>Streak nyala!</b> (${r.lit.length})\n${nameList(r.lit)}`);
  }
  if (r.requested.length > 0) {
    parts.push(
      `📨 <b>Permintaan nyalakan api terkirim</b> (${r.requested.length})\n${nameList(r.requested)}`,
    );
  }
  if (r.failed > 0) {
    parts.push(
      `⚠️ ${r.failed} tombol sudah diklik tapi statusnya belum berubah.`,
    );
  }
  if (manual) parts.push(`✅ <b>Selesai.</b> ${summarize(r)}`);
  return parts.join("\n\n");
}

export async function runAndNotify(
  userId: number,
  opts: { manual: boolean },
): Promise<void> {
  const user = store.get(userId);
  if (!user) return;

  if (running.has(userId)) {
    if (opts.manual)
      await notify(userId, "⏳ Prosesmu masih berjalan, tunggu sebentar.");
    return;
  }

  running.add(userId);
  try {
    if (opts.manual) await notify(userId, "▶️ Memeriksa streak...");
    const onProgress: ProgressFn | undefined = opts.manual
      ? (t) => progress(userId, t)
      : undefined;
    const result = await semaphore.run(() => execute(user, onProgress));
    log("run", userId, summarize(result));
    store.update(userId, {
      lastRunAt: Date.now(),
      lastResult: summarize(result),
    });

    if (
      result.lit.length > 0 ||
      result.requested.length > 0 ||
      result.failed > 0
    ) {
      await notify(userId, resultMessage(result, opts.manual));
    } else if (opts.manual) {
      await notify(
        userId,
        "✅ <b>Selesai.</b> Tidak ada tombol yang perlu diklik 👌",
      );
    }
  } catch (e) {
    logError("run", userId, e);
    if (isAuthError(e)) {
      store.update(userId, {
        enabled: false,
        lastRunAt: Date.now(),
        lastResult: "Sesi berakhir",
      });
      await notify(
        userId,
        "🔒 Sesi login berakhir. Kirim /login untuk masuk lagi.",
      );
    } else {
      store.update(userId, {
        lastRunAt: Date.now(),
        lastResult: `Gagal: ${errMsg(e)}`,
      });
      if (opts.manual)
        await notify(userId, `❌ Gagal: ${escapeHtml(errMsg(e))}`);
    }
  } finally {
    running.delete(userId);
  }
}
