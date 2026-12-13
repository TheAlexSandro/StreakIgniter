import { createClient, exportSession } from "./client";
import { normalizeCode, normalizePhone } from "../helpers/text";
import type { PromptKind } from "../types";

export interface Prompter {
  ask(kind: PromptKind): Promise<string>;
  error(message: string): Promise<void>;
}

const FATAL = /PHONE_NUMBER_INVALID|PHONE_NUMBER_BANNED|API_ID_INVALID|FLOOD|LOGIN_CANCELLED|LOGIN_TIMEOUT/;

export async function loginViaPrompter(p: Prompter): Promise<{ session: string; phone: string }> {
  const client = createClient();
  let phone = "";
  try {
    await client.start({
      phoneNumber: async () => {
        phone = normalizePhone(await p.ask("phone"));
        return phone;
      },
      phoneCode: async () => normalizeCode(await p.ask("code")),
      password: async () => p.ask("password"),
      onError: async (err: Error) => {
        await p.error(err.message);
        return FATAL.test(err.message);
      },
    });
    return { session: exportSession(client), phone };
  } finally {
    await client.disconnect().catch(() => {});
  }
}
