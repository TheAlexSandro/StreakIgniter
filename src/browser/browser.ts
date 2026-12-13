import { Browser, chromium } from "playwright";
import { config } from "../config";

let browser: Browser | null = null;
export async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({ headless: config.headless });
  }
  return browser;
}

export async function closeBrowser(): Promise<void> {
  await browser?.close().catch(() => {});
  browser = null;
}
