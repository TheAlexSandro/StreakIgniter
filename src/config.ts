function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Env ${name} wajib diisi (lihat .env.example)`);
  return v;
}

export const config = {
  apiId: Number(required("TG_API_ID")),
  apiHash: required("TG_API_HASH"),
  controlBotToken: required("CONTROL_BOT_TOKEN"),
  encryptionKey: required("ENCRYPTION_KEY"),
  streakBot: required("STREAK_BOT").replace(/^@/, ""),

  buttonText: process.env.BUTTON_TEXT || "Buka Streak Teman",
  tabText: process.env.TAB_TEXT || "Streak",
  turnText: process.env.TURN_TEXT || "giliranmu|streak|req nyalakan api",

  headless: process.env.HEADLESS !== "0",
  maxConcurrent: Number(process.env.MAX_CONCURRENT || 2),
  defaultIntervalMin: Number(process.env.DEFAULT_INTERVAL_MIN || 360),
  dataDir: process.env.DATA_DIR || "data",
  allowedUsers: (process.env.ALLOWED_USERS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number),
};
