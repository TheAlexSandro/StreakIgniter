import type { Bot } from "grammy";
import { logError } from "./helpers/logger";

let api: Bot["api"] | null = null;

const lastMessage = new Map<number, number>();

export const setNotifierApi = (a: Bot["api"]) => {
  api = a;
};

export async function notify(userId: number, html: string): Promise<void> {
  if (!api) return;
  try {
    const sent = await api.sendMessage(userId, html, { parse_mode: "HTML" });

    const prevId = lastMessage.get(userId);
    lastMessage.set(userId, sent.message_id);

    if (prevId) {
      api.deleteMessage(userId, prevId).catch(() => {});
    }
  } catch (e) {
    logError("notify", userId, e);
  }
}
