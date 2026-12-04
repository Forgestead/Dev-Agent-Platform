import type { Frame, Page } from '@playwright/test';

// The web app (web/) is the one document of the window: screens already moved to React are drawn in it,
// the others are the old documents loaded as full-size frames (iframe.tabframe, title = old document path).
// Specs open a screen with openScreen() and work on the returned Frame, so they do not care which kind it is.
// When a screen moves to React, add its path here (and the frame becomes the main document).
export const REACT_SCREENS: ReadonlySet<string> = new Set(['/home', '/agent', '/research', '/messenger', '/platform']);

/** Screen address (`/agent`) of a screen or old document path (`/agent.html`, `/` = home). */
export function screenPath(url: string): string {
  const path = new URL(url, 'http://x').pathname.replace(/\.html$/, '');
  return path === '/' ? '/home' : path;
}

/** Old document path of a screen (`/agent` → `/agent.html`), the title of its frame. */
export function pagePath(url: string): string {
  return `${screenPath(url)}.html`;
}

/** Frame showing a screen right now: the main document for React screens, else its visible tab frame. */
export async function screenFrame(page: Page, url: string): Promise<Frame> {
  if (REACT_SCREENS.has(screenPath(url))) return page.mainFrame();
  const el = await page.waitForSelector(`iframe.tabframe[title="${pagePath(url)}"][data-on="1"]`);
  const frame = await el.contentFrame();
  if (frame === null) throw new Error(`no frame for ${url}`);
  await frame.waitForLoadState('domcontentloaded');
  return frame;
}

/** Opens a screen by its address (`/agent#ref=…`; old `/agent.html` paths are accepted) and returns its frame. */
export async function openScreen(page: Page, url: string): Promise<Frame> {
  const u = new URL(url, 'http://x');
  await page.goto(screenPath(url) + u.search + u.hash);
  return screenFrame(page, url);
}

/** Reloads the window and returns the screen's frame again. */
export async function reloadScreen(page: Page, url: string): Promise<Frame> {
  await page.reload();
  return screenFrame(page, url);
}
