import { sequentialize } from "@grammyjs/runner";
import { Bot } from "grammy";
import { config } from "../config";
import { decrypt, encrypt } from "../helpers/crypto";
import { errMsg } from "../helpers/errors";
import { logError } from "../helpers/logger";
import { escapeHtml, maskPhone } from "../helpers/text";
import { formatTime } from "../helpers/time";
import { schedule, unschedule } from "../scheduler";
import { isRunning, runAndNotify } from "../services/streakService";
import { store } from "../store";
import { logoutSession } from "../telegram/client";
import { loginViaPrompter } from "../telegram/login";
import { LoginFlow } from "./loginFlow";

const HELP = `<b>Streak Teman Auto</b>
Bot ini menyalakan streak otomatis dan mengabari kamu kalau berhasil.

/login - masuk dengan akun Telegram-mu
/run - cek & nyalakan streak sekarang
/status - lihat status
/interval &lt;menit&gt; - atur jarak pengecekan (30-1440)
/pause, /resume - jeda / lanjutkan otomatis
/logout - hapus sesi & keluar
/cancel - batalkan proses login`;

export function createControlBot(): Bot {
  const bot = new Bot(config.controlBotToken);
  const flows = new Map<number, LoginFlow>();

  bot.use(sequentialize((ctx) => ctx.chat?.id.toString()));
  bot.use(async (ctx, next) => {
    const id = ctx.from?.id;
    if (!id || ctx.chat?.type !== "private") return;
    if (config.allowedUsers.length && !config.allowedUsers.includes(id)) {
      await ctx.reply("Maaf, bot ini bersifat privat.");
      return;
    }
    await next();
  });

  bot.command(["start", "help"], (ctx) =>
    ctx.reply(HELP, { parse_mode: "HTML" }),
  );
  bot.command("login", async (ctx) => {
    const id = ctx.from!.id;
    const a = await ctx.reply(`⏳ Memproses...`);
    if (flows.has(id)) {
      await ctx.reply(
        "Proses login masih berjalan. Kirim /cancel untuk membatalkan.",
      );
      return;
    }
    const flow = new LoginFlow((html) =>
      ctx.reply(html, { parse_mode: "HTML" }),
    );
    flows.set(id, flow);

    try {
      ctx.api.deleteMessage(ctx.chat.id, a.message_id);
    } catch {}
    void (async () => {
      try {
        const { session, phone } = await loginViaPrompter(flow);
        const old = store.get(id);
        store.upsert({
          id,
          sessionEnc: encrypt(session),
          phoneHint: maskPhone(phone),
          intervalMin: old?.intervalMin ?? config.defaultIntervalMin,
          enabled: true,
          createdAt: old?.createdAt ?? Date.now(),
          lastRunAt: old?.lastRunAt,
          lastResult: old?.lastResult,
        });
        await ctx.reply(
          "✅ Login berhasil! Pengecekan pertama akan jalan sebentar lagi.",
        );
        schedule(id, 15_000);
      } catch (e) {
        const m = errMsg(e);
        let text = `❌ Login gagal: ${escapeHtml(m)}`;
        if (m.includes("LOGIN_CANCELLED")) text = "Login dibatalkan.";
        else if (m.includes("LOGIN_TIMEOUT"))
          text = "⌛ Waktu habis. Kirim /login untuk mengulang.";
        else logError("login", id, e);
        await ctx.reply(text, { parse_mode: "HTML" }).catch(() => {});
      } finally {
        flows.delete(id);
      }
    })();
  });

  bot.command("cancel", async (ctx) => {
    const flow = flows.get(ctx.from!.id);
    if (!flow)
      return void (await ctx.reply("Tidak ada proses login yang berjalan."));
    flow.cancel();
  });

  bot.command("run", async (ctx) => {
    const id = ctx.from!.id;
    if (!store.get(id))
      return void (await ctx.reply("Belum login. Kirim /login dulu."));
    if (isRunning(id))
      return void (await ctx.reply("⏳ Prosesmu masih berjalan."));
    void runAndNotify(id, { manual: true });
  });

  bot.command("status", async (ctx) => {
    const u = store.get(ctx.from!.id);
    if (!u) return void (await ctx.reply("Belum login. Kirim /login dulu."));
    await ctx.reply(
      [
        `<b>Status</b>`,
        `Akun: ${escapeHtml(u.phoneHint)}`,
        `Otomatis: ${u.enabled ? "aktif ✅" : "nonaktif ⏸"}`,
        `Interval: ${u.intervalMin} menit`,
        `Terakhir jalan: ${formatTime(u.lastRunAt)}`,
        `Hasil: ${escapeHtml(u.lastResult ?? "-")}`,
      ].join("\n"),
      { parse_mode: "HTML" },
    );
  });

  bot.command("interval", async (ctx) => {
    const id = ctx.from!.id;
    if (!store.get(id))
      return void (await ctx.reply("Belum login. Kirim /login dulu."));
    const n = Number(ctx.match);
    if (!Number.isFinite(n) || n < 30 || n > 1440) {
      return void (await ctx.reply(
        "Pakai: /interval 360 (antara 30 sampai 1440 menit)",
      ));
    }
    store.update(id, { intervalMin: Math.round(n) });
    schedule(id);
    await ctx.reply(`✅ Interval diatur ke ${Math.round(n)} menit.`);
  });

  bot.command("pause", async (ctx) => {
    const id = ctx.from!.id;
    if (!store.get(id)) return void (await ctx.reply("Belum login."));
    store.update(id, { enabled: false });
    unschedule(id);
    await ctx.reply("⏸ Otomatis dijeda. /resume untuk melanjutkan.");
  });

  bot.command("resume", async (ctx) => {
    const id = ctx.from!.id;
    if (!store.get(id)) return void (await ctx.reply("Belum login."));
    store.update(id, { enabled: true });
    schedule(id, 10_000);
    await ctx.reply("▶️ Otomatis dilanjutkan.");
  });

  bot.command("logout", async (ctx) => {
    const id = ctx.from!.id;
    const u = store.get(id);
    if (!u) return void (await ctx.reply("Kamu belum login."));
    unschedule(id);
    await logoutSession(decrypt(u.sessionEnc));
    store.remove(id);
    await ctx.reply("👋 Sesi dihapus dan dikeluarkan dari akunmu.");
  });

  bot.on("message:text", async (ctx) => {
    const flow = flows.get(ctx.from.id);
    if (flow?.feed(ctx.message.text)) {
      await ctx.deleteMessage().catch(() => {});
    }
  });

  return bot;
}
