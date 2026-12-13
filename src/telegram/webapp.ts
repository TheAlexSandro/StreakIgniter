import { Api, TelegramClient } from "teleproto";
import { config } from "../config";
import { sleep } from "../helpers/time";

interface WebAppButton {
  url: string;
  simple: boolean;
}

function toWebAppButton(btn: any): WebAppButton | null {
  const typeName: string | undefined = btn?.type?.className ?? btn?.className;
  const url: string | undefined = btn?.type?.url ?? btn?.url;
  if (!typeName || !url) return null;
  if (/SimpleWebView$/.test(typeName)) return { url, simple: true };
  if (/WebView$/.test(typeName)) return { url, simple: false };
  return null;
}

async function findButton(client: TelegramClient): Promise<WebAppButton | null> {
  const msgs = await client.getMessages(config.streakBot, { limit: 15 });
  for (const m of msgs) {
    const rows = (m.replyMarkup as any)?.rows ?? [];
    for (const row of rows) {
      for (const btn of row.buttons) {
        if (!String(btn.text).includes(config.buttonText)) continue;
        const found = toWebAppButton(btn);
        if (found) return found;
      }
    }
  }
  return null;
}

export async function openStreakWebView(
  client: TelegramClient
): Promise<{ url: string; stop: () => void }> {
  const peer = await client.getInputEntity(config.streakBot);

  let btn = await findButton(client);
  for (let i = 0; !btn && i < 3; i++) {
    await client.sendMessage(config.streakBot, { message: "/start" });
    await sleep(2500);
    btn = await findButton(client);
  }
  if (!btn) {
    throw new Error(`Tombol "${config.buttonText}" tidak ditemukan di chat @${config.streakBot}`);
  }

  if (btn.simple) {
    const r: any = await client.invoke(
      new Api.messages.RequestSimpleWebView({ bot: peer, url: btn.url, platform: "android" })
    );
    return { url: r.url, stop: () => {} };
  }

  const r = (await client.invoke(
    new Api.messages.RequestWebView({ peer, bot: peer, platform: "android", url: btn.url })
  )) as Api.WebViewResultUrl;

  const timer = r.queryId
    ? setInterval(() => {
        client
          .invoke(new Api.messages.ProlongWebView({ peer, bot: peer, queryId: r.queryId! }))
          .catch(() => {});
      }, 60_000)
    : undefined;

  return { url: r.url, stop: () => timer && clearInterval(timer) };
}
