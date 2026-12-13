import { Api, TelegramClient } from "teleproto";
import { StringSession } from "teleproto/sessions";
import { config } from "../config";
import { SessionExpiredError } from "../helpers/errors";

export function createClient(session = ""): TelegramClient {
  return new TelegramClient(
    new StringSession(session),
    config.apiId,
    config.apiHash,
    {
      connectionRetries: 5,
    },
  );
}

export const exportSession = (client: TelegramClient): string =>
  String(client.session.save());

export async function connectWithSession(
  session: string,
): Promise<TelegramClient> {
  const client = createClient(session);
  await client.connect();
  let ok = false;
  try {
    ok = await client.checkAuthorization();
  } catch {
    ok = false;
  }
  if (!ok) {
    await client.disconnect().catch(() => {});
    throw new SessionExpiredError();
  }
  return client;
}

export async function logoutSession(session: string): Promise<void> {
  const client = createClient(session);
  try {
    await client.connect();
    await client.invoke(new Api.auth.LogOut());
  } catch {
  } finally {
    await client.disconnect().catch(() => {});
  }
}
