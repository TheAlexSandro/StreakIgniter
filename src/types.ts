export interface UserRecord {
  id: number; // ID Telegram user
  sessionEnc: string; // StringSession terenkripsi
  phoneHint: string;
  intervalMin: number;
  enabled: boolean;
  createdAt: number;
  lastRunAt?: number;
  lastResult?: string;
}

export interface StreakResult {
  clicked: number; // tombol "Giliranmu" yang diklik
  lit: string[]; // nama teman yang berhasil jadi "Nyala"
  requested: string[]; // nama teman yang diminta lewat tombol "Req nyalakan api"
  failed: number; // diklik tapi tidak berubah
}

export type PromptKind = "phone" | "code" | "password";
