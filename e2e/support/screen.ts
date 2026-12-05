import type { Frame, Page } from '@playwright/test';

// The web app (web/) is the one document of the window: every screen is drawn in it. Specs open a screen with
// openScreen() and work on the returned Frame (the page's main frame) — old document paths (/agent.html) are accepted.

/** Screen address (`/agent`) of a screen or old document path (`/agent.html`, `/` = home). */
export function screenPath(url: string): string {
  const path = new URL(url, 'http://x').pathname.replace(/\.html$/, '');
  return path === '/' ? '/home' : path;
}

/** Frame showing the screens: the main document. */
export async function screenFrame(page: Page): Promise<Frame> {
  return page.mainFrame();
}

/** Opens a screen by its address (`/agent#ref=…`; old `/agent.html` paths are accepted) and returns its frame. */
export async function openScreen(page: Page, url: string): Promise<Frame> {
  const u = new URL(url, 'http://x');
  await page.goto(screenPath(url) + u.search + u.hash);
  return page.mainFrame();
}

/** Reloads the window and returns the frame again. */
export async function reloadScreen(page: Page): Promise<Frame> {
  await page.reload();
  return page.mainFrame();
}
