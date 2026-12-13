import fs from "node:fs";
import path from "node:path";
import { config } from "./config";
import type { UserRecord } from "./types";

const file = path.join(config.dataDir, "users.json");
let cache: Record<string, UserRecord> = {};

function persist() {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export const store = {
  init() {
    fs.mkdirSync(config.dataDir, { recursive: true });
    if (fs.existsSync(file)) cache = JSON.parse(fs.readFileSync(file, "utf8"));
  },
  get: (id: number): UserRecord | undefined => cache[id],
  all: (): UserRecord[] => Object.values(cache),
  upsert(user: UserRecord) {
    cache[user.id] = user;
    persist();
  },
  update(id: number, patch: Partial<UserRecord>) {
    if (!cache[id]) return;
    cache[id] = { ...cache[id], ...patch };
    persist();
  },
  remove(id: number) {
    delete cache[id];
    persist();
  },
};
