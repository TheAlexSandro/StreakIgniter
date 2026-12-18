import fs from "node:fs";
import path from "node:path";
import { Locator, Page } from "playwright";
import { getBrowser } from "./browser";
import { config } from "../config";
import { log } from "../helpers/logger";
import { sleep, sleepRandom, waitUntil } from "../helpers/time";
import type { StreakResult } from "../types";

export type ProgressFn = (html: string) => Promise<void> | void;

const TURN_PATTERN = `^[^\\p{L}\\p{N}]*(?:${config.turnText})[^\\p{L}\\p{N}]*$`;
const TURN_SELECTOR = '[data-turn-btn="1"]';
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const OVERLAY_SELECTOR = "#zmModal.on, .zm.on, .invo.on";
const INVITE_SELECTOR = ".invo.on";
const LISTS = ["Teman", "Grup", "Pasangan"];

export async function runStreak(
  webUrl: string,
  label: string,
  onProgress?: ProgressFn,
): Promise<StreakResult> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript("window.__name = window.__name || ((f) => f);");
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);

  try {
    await page.goto(webUrl, { waitUntil: "domcontentloaded" });
    await onProgress?.("🌐 Memuat halaman streak...");
    await openStreakTab(page);
    return await clickAllLists(page, label, onProgress);
  } catch (e) {
    await saveDebugShot(page, label);
    throw e;
  } finally {
    await context.close().catch(() => {});
  }
}

async function openStreakTab(page: Page): Promise<boolean> {
  const tab = page.getByText(config.tabText, { exact: true }).last();

  const appeared = await tab
    .waitFor({ state: "visible", timeout: 20_000 })
    .then(
      () => true,
      () => false,
    );
  if (!appeared) return false;

  await page
    .waitForLoadState("networkidle", { timeout: 8_000 })
    .catch(() => {});
  const invite = page.locator(INVITE_SELECTOR).first();
  await invite
    .waitFor({ state: "hidden", timeout: 20_000 })
    .catch(() =>
      log("overlay", "elemen undangan masih tampil setelah menunggu"),
    );

  const stillThere = await tab
    .waitFor({ state: "visible", timeout: 5_000 })
    .then(
      () => true,
      () => false,
    );
  if (!stillThere) return false;

  try {
    await tab.click({ timeout: 5_000 });
  } catch {
    await invite.evaluate((el) => el.classList.remove("on")).catch(() => {});
    try {
      await tab.click({ timeout: 5_000 });
    } catch {
      await tab.evaluate((el) => (el as HTMLElement).click(), undefined, {
        timeout: 3_000,
      });
    }
  }
  await sleep(1500);
  return true;
}

async function tagTurnButtons(page: Page): Promise<number> {
  return page.evaluate((pattern) => {
    const re = new RegExp(pattern, "iu");
    const textOf = (el: Element) =>
      ((el as HTMLElement).innerText || "").trim();
    const lineCount = (el: HTMLElement) =>
      el.innerText.split("\n").filter((l) => l.trim()).length;

    const isVisible = (el: HTMLElement) => {
      if (!el.getClientRects().length) return false;
      if (el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
      const s = getComputedStyle(el);
      return s.display !== "none" && s.visibility !== "hidden";
    };

    document.querySelectorAll("[data-turn-btn]").forEach((e) => {
      e.removeAttribute("data-turn-btn");
      e.removeAttribute("data-turn-name");
      e.removeAttribute("data-turn-kind");
    });

    let count = 0;
    document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
      if (!isVisible(el)) return;
      if (!re.test(textOf(el))) return;
      if (Array.from(el.children).some((c) => re.test(textOf(c)))) return;

      let row: HTMLElement | null = el.parentElement;
      while (row && lineCount(row) < 3) row = row.parentElement;
      if (!row || !/kalian|hari|nyala/i.test(row.innerText)) return;

      const name =
        row.innerText
          .split("\n")
          .map((l) => l.trim())
          .find(
            (l) =>
              l &&
              !/^\d+$/.test(l) &&
              !/^(kalian|sudah|hari|giliranmu|streak|nyala)/i.test(l),
          ) || "teman";

      el.setAttribute("data-turn-btn", "1");
      el.setAttribute("data-turn-name", name);
      el.setAttribute(
        "data-turn-kind",
        /^[^a-z]*req/i.test(textOf(el)) ? "req" : "turn",
      );
      count++;
    });
    return count;
  }, TURN_PATTERN);
}

async function clickAllLists(
  page: Page,
  label: string,
  onProgress?: ProgressFn,
): Promise<StreakResult> {
  const total: StreakResult = { clicked: 0, lit: [], requested: [], failed: 0 };

  for (let i = 0; i < LISTS.length; i++) {
    const name = LISTS[i];
    const head = `📋 Daftar <b>${name}</b> (${i + 1}/${LISTS.length})`;
    const stats = (lit: number, req: number) =>
      `${head}\n🔥 Nyala: ${lit} · 📨 Req: ${req}`;

    const filter = page
      .getByText(name, { exact: true })
      .filter({ visible: true })
      .first();
    const found = await filter
      .waitFor({ state: "visible", timeout: 5_000 })
      .then(
        () => true,
        () => false,
      );
    if (!found) {
      log(label, `filter ${name} tidak ditemukan, dilewati`);
      continue;
    }

    await onProgress?.(stats(total.lit.length, total.requested.length));
    await dismissOverlays(page);
    await safeClick(filter);
    await sleep(1200);
    await page.mouse.wheel(0, -3000);
    await sleep(300);
    log(label, `memeriksa daftar ${name}`);

    const r = await clickAllTurns(page, label, (cur) =>
      onProgress?.(
        stats(
          total.lit.length + cur.lit.length,
          total.requested.length + cur.requested.length,
        ),
      ),
    );

    const tag = (n: string) =>
      name === "Teman" ? n : `${n} (${name.toLowerCase()})`;
    total.clicked += r.clicked;
    total.failed += r.failed;
    total.lit.push(...r.lit.map(tag));
    total.requested.push(...r.requested.map(tag));
  }
  return total;
}

async function clickAllTurns(
  page: Page,
  label: string,
  onStep?: (r: StreakResult) => Promise<void> | void,
): Promise<StreakResult> {
  const result: StreakResult = {
    clicked: 0,
    lit: [],
    requested: [],
    failed: 0,
  };
  let skip = 0;
  let idle = 0;
  let miss = 0;

  for (let i = 0; i < 150 && idle < 3; i++) {
    await dismissOverlays(page);
    const total = await tagTurnButtons(page);

    if (skip >= total) {
      await page.mouse.wheel(0, 600);
      await sleep(800);
      idle++;
      continue;
    }
    idle = 0;

    const btn = page.locator(TURN_SELECTOR).nth(skip);
    await btn
      .evaluate((el) => el.scrollIntoView({ block: "center" }), undefined, {
        timeout: 2000,
      })
      .catch(() => {});
    await sleep(500);
    await tagTurnButtons(page);

    const attr = (a: string) =>
      btn.getAttribute(a, { timeout: 2000 }).catch(() => null);
    const name = (await attr("data-turn-name")) ?? "teman";
    const kind = (await attr("data-turn-kind")) ?? "turn";

    if (!(await safeClick(btn))) {
      log(label, `tombol ${name} hilang sebelum diklik, coba lagi`);
      if (++miss >= 5) {
        skip++;
        miss = 0;
      }
      await sleep(1000);
      continue;
    }
    miss = 0;
    result.clicked++;

    const ok = await waitUntil(
      async () => (await tagTurnButtons(page)) < total,
      8000,
    );
    if (ok) {
      if (kind === "req") {
        result.requested.push(name);
        log(label, `permintaan nyalakan api terkirim ke ${name}`);
      } else {
        result.lit.push(name);
        log(label, `nyala dengan ${name}`);
      }
    } else {
      result.failed++;
      skip++;
      const info = await btn
        .evaluate((el) => {
          const h = el as HTMLElement;
          const p = h.parentElement;
          const vis = h.getClientRects().length > 0 ? "tampil" : "tersembunyi";
          return (
            `${h.tagName.toLowerCase()}.${h.getAttribute("class")} ${vis} ` +
            `"${(h.innerText || "").trim().slice(0, 40)}" ` +
            `<- ${p?.tagName.toLowerCase()}.${p?.getAttribute("class")}`
          );
        })
        .catch(() => "?");
      log(label, `klik ${name} tidak berubah [${info}]`);
    }
    await onStep?.(result);
    await sleepRandom(1200, 2500);
  }
  return result;
}

async function dismissOverlays(page: Page) {
  for (let n = 0; n < 3; n++) {
    const modal = page.locator(OVERLAY_SELECTOR).first();
    if (!(await modal.isVisible().catch(() => false))) return;
    log("overlay", "modal terbuka, mencoba menutup");
    await closeOverlay(page, modal);
  }
}

async function closeOverlay(page: Page, modal: Locator) {
  const isOpen = () => modal.isVisible().catch(() => false);

  await page.keyboard.press("Escape").catch(() => {});
  await sleep(400);
  if (!(await isOpen())) return;

  const close = modal
    .locator(
      '[class*="close" i], [aria-label*="close" i], [aria-label*="tutup" i], ' +
        'button:has-text("×"), button:has-text("Tutup"), button:has-text("OK"), ' +
        'button:has-text("Oke"), button:has-text("Nanti"), button:has-text("Lewati")',
    )
    .first();
  if (await close.isVisible().catch(() => false)) {
    await close.click({ timeout: 2000 }).catch(() => {});
    await sleep(400);
    if (!(await isOpen())) return;
  }

  await modal
    .click({ position: { x: 5, y: 5 }, timeout: 2000 })
    .catch(() => {});
  await sleep(400);
  if (!(await isOpen())) return;
  await modal.evaluate((el) => el.classList.remove("on")).catch(() => {});
}

async function safeClick(btn: Locator): Promise<boolean> {
  await btn
    .evaluate((el) => el.scrollIntoView({ block: "center" }), undefined, {
      timeout: 2000,
    })
    .catch(() => {});
  await sleep(300);
  try {
    await btn.click({ timeout: 4000 });
    return true;
  } catch {
    return btn
      .evaluate((el) => (el as HTMLElement).click(), undefined, {
        timeout: 3000,
      })
      .then(
        () => true,
        () => false,
      );
  }
}

async function saveDebugShot(page: Page, label: string) {
  try {
    const dir = path.join(config.dataDir, "errors");
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({
      path: path.join(dir, `${label}-${Date.now()}.png`),
      fullPage: true,
    });
  } catch {}
}
