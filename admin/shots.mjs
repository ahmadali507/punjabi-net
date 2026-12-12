/**
 * Screenshots for change cards: a desktop and a phone picture of each page, as JPEG (small on disk).
 * Uses the playwright-core and headless Chromium already installed on the VPS (not a site dependency).
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(join(homedir(), '.local/tools/'));
const { chromium } = require('playwright-core');

function browserPath() {
  return execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
}

export const VIEWS = [['desktop', 1280, 800], ['phone', 390, 844]];

/**
 * Takes pictures of `paths` on `base` into `dir`, named `<label>-<n>-<view>.jpg`.
 * Returns [{ path, view, file, status }]; a page that fails is reported, not thrown.
 */
export async function capture(base, paths, dir, label, focus = null) {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: browserPath() });
  const out = [];
  try {
    for (const [view, width, height] of VIEWS) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: view === 'phone' ? 2 : 1, colorScheme: 'light', isMobile: view === 'phone', hasTouch: view === 'phone' });
      const page = await ctx.newPage();
      for (const [n, p] of paths.entries()) {
        const file = `${label}-${n}-${view}.jpg`;
        try {
          const res = await page.goto(new URL(p, base).href, { waitUntil: 'networkidle', timeout: 45_000 });
          await page.waitForTimeout(400);
          // With a focus selector, the picture starts at the changed part instead of the top of the page.
          const target = focus ? await page.$(focus).catch(() => null) : null;
          if (target) {
            await target.scrollIntoViewIfNeeded();
            await page.evaluate(() => window.scrollBy(0, -80));
            await page.waitForTimeout(300);
            await page.screenshot({ path: join(dir, file), type: 'jpeg', quality: 72 });
          } else {
            await page.screenshot({ path: join(dir, file), type: 'jpeg', quality: 72, fullPage: true });
          }
          out.push({ path: p, view, file, status: res?.status() ?? 0 });
        } catch (e) {
          out.push({ path: p, view, file: null, status: 0, error: e.message.split('\n')[0] });
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  return out;
}
