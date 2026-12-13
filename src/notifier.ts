import type { Bot } from "grammy";
import { logError } from "./helpers/logger";

let api: Bot["api"] | null = null;

const lastMessage = new Map<number, number>();
const lastEdit = new Map<number, { text: string; at: number }>();
const EDIT_GAP_MS = 1200;

export const setNotifierApi = (a: Bot["api"]) => {
  api = a;
};

export async function notify(userId: number, html: string): Promise<void> {
  if (!api) return;
  try {
    const sent = await api.sendMessage(userId, html, { parse_mode: "HTML" });

    const prevId = lastMessage.get(userId);
    lastMessage.set(userId, sent.message_id);
    lastEdit.delete(userId);

    if (prevId) {
      await api.deleteMessage(userId, prevId).catch(() => {});
    }
  } catch (e) {
    logError("notify", userId, e);
  }
}

export async function progress(userId: number, html: string): Promise<void> {
  if (!api) return;
  const id = lastMessage.get(userId);
  if (!id) return notify(userId, html);

  const prev = lastEdit.get(userId);
  if (prev?.text === html) return;
  if (prev) {
    const wait = EDIT_GAP_MS - (Date.now() - prev.at);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  try {
    await api.editMessageText(userId, id, html, { parse_mode: "HTML" });
    lastEdit.set(userId, { text: html, at: Date.now() });
  } catch (e) {
    if (!/not modified/i.test(String(e))) logError("progress", userId, e);
  }
}
