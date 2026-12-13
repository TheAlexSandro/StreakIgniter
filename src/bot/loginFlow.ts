import { escapeHtml } from "../helpers/text";
import type { Prompter } from "../telegram/login";
import type { PromptKind } from "../types";

const PROMPTS: Record<PromptKind, string> = {
  phone:
    "📱 Kirim nomor HP akun Telegram-mu dengan kode negara, contoh <code>+628123456789</code>.",
  code:
    "🔑 Telegram mengirim kode login ke aplikasimu. Kirim kodenya <b>dengan tanda hubung</b>, " +
    "contoh <code>1-2-3-4-5</code>. Kalau dikirim polos, Telegram otomatis membatalkan kodenya.",
  password:
    "🔒 Akunmu memakai verifikasi 2 langkah. Kirim password 2FA-nya (pesannya akan kuhapus setelah dibaca).",
};

const TIMEOUT_MS = 5 * 60_000;

export class LoginFlow implements Prompter {
  private pending?: {
    resolve: (v: string) => void;
    reject: (e: Error) => void;
    timer: NodeJS.Timeout;
  };
  private cancelled = false;

  constructor(private send: (html: string) => Promise<unknown>) {}

  ask(kind: PromptKind): Promise<string> {
    if (this.cancelled) return Promise.reject(new Error("LOGIN_CANCELLED"));
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = undefined;
        reject(new Error("LOGIN_TIMEOUT"));
      }, TIMEOUT_MS);
      this.pending = { resolve, reject, timer };
      this.send(PROMPTS[kind]).catch(reject);
    });
  }

  async error(message: string): Promise<void> {
    await this.send(`⚠️ ${escapeHtml(message)}`).catch(() => {});
  }

  feed(text: string): boolean {
    if (!this.pending) return false;
    const p = this.pending;
    this.pending = undefined;
    clearTimeout(p.timer);
    p.resolve(text.trim());
    return true;
  }

  cancel() {
    this.cancelled = true;
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.reject(new Error("LOGIN_CANCELLED"));
      this.pending = undefined;
    }
  }
}
