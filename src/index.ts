import { run } from "@grammyjs/runner";
import { createControlBot } from "./bot/controlBot";
import { closeBrowser } from "./browser/browser";
import { log, logError } from "./helpers/logger";
import { setNotifierApi } from "./notifier";
import { scheduleAll, stopAll } from "./scheduler";
import { store } from "./store";

async function main() {
  store.init();

  const bot = createControlBot();
  setNotifierApi(bot.api);
  bot.catch((err) => logError("bot", err.error));

  await bot.init();
  scheduleAll();

  const runner = run(bot);
  log("bot", `@${bot.botInfo.username} siap`);

  const shutdown = async () => {
    stopAll();
    if (runner.isRunning()) await runner.stop().catch(() => {});
    await closeBrowser();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  await runner.task();
}

main().catch((e) => {
  logError("fatal", e);
  process.exit(1);
});
