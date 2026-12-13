export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function normalizePhone(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.startsWith("0")) return "+62" + d.slice(1);
  return "+" + d;
}

export const normalizeCode = (raw: string) => raw.replace(/\D/g, "");

export const maskPhone = (phone: string) =>
  phone.length > 7 ? `${phone.slice(0, 4)}****${phone.slice(-3)}` : "****";
