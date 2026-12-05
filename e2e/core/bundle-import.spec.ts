import { test, expect, type Frame, type Page } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen } from '../support/screen.ts';

const BUNDLE_FORMAT = 'dev-agent-bundle';
const LITERAL_HTML = '<b>literal</b>';

// The bundle is handed to the hidden file input as an in-memory buffer (no file on disk).
async function pickBundle(ui: Frame, bundle: unknown): Promise<void> {
  await ui.locator('#bundleFile').setInputFiles({
    name: 'qa-bundle.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bundle), 'utf-8'),
  });
}

async function mcpNames(page: Page): Promise<string[]> {
  const res = await page.request.get('/api/mcp-servers');
  const body = (await res.json()) as { servers: { name: string }[] };
  return body.servers.map((s) => s.name);
}

test('TC-025 stdio MCP 묶음: 확인 창·체크 전 비활성·취소 시 저장 없음·체크 후 저장', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const name = `qa-mcp-${Date.now().toString(36)}`;
  const bundle = {
    format: BUNDLE_FORMAT,
    mcpServers: [{ name, type: 'stdio', command: 'node', args: `--qa-flag\n${LITERAL_HTML}`, enabled: true }],
  };
  const ui = await openScreen(page, '/settings#s=system');
  const dlg = ui.locator('#bundleDlg');
  const cancel = dlg.locator('.bc-btns').getByRole('button', { name: '취소' });
  const ok = dlg.locator('.bc-btns').getByRole('button', { name: '가져오기' });

  try {
    await expect(ui.locator('#bundleFile')).toBeAttached();
    await pickBundle(ui, bundle);
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('#bcCount')).toContainText('MCP 서버 1');
    await expect(dlg.locator('#bcStdio')).toContainText(name);
    await expect(dlg.locator('#bcStdio')).toContainText('node');
    await expect(dlg.locator('#bcStdio')).toContainText('--qa-flag');
    // Bundle content must be shown as text, never parsed as HTML.
    await expect(dlg.locator('#bcStdio')).toContainText(LITERAL_HTML);
    await expect(dlg.locator('#bcStdio b')).toHaveCount(0);
    await expect(dlg.locator('#bcWarn')).toBeVisible();
    await expect(ok).toBeDisabled();
    await shot(page, testInfo, 'dialog-unchecked');

    await cancel.click();
    await expect(dlg).toBeHidden();
    expect(await mcpNames(page)).not.toContain(name);
    await shot(page, testInfo, 'cancelled');

    await pickBundle(ui, bundle);
    await expect(dlg).toBeVisible();
    await expect(ok).toBeDisabled();
    await dlg.locator('#bcAck').check();
    await expect(ok).toBeEnabled();
    await shot(page, testInfo, 'dialog-checked');
    await ok.click();
    await expect(dlg).toBeHidden();
    await expect.poll(async () => mcpNames(page)).toContain(name);
    await shot(page, testInfo, 'imported');
  } finally {
    await page.request.post(`/api/mcp-servers/delete?name=${encodeURIComponent(name)}`);
  }
  expect(await mcpNames(page)).not.toContain(name);
  expect(errors).toEqual([]);
});

test('TC-025 stdio 없는 묶음(스킬 1개): 경고 없이 항목 수만, 가져오면 스킬 반영', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const name = `qa-bskill-${Date.now().toString(36)}`;
  const bundle = {
    format: BUNDLE_FORMAT,
    skills: [{ name, description: 'QA 묶음 스킬', body: '- QA 확인용 지침', enabled: true }],
  };
  const ui = await openScreen(page, '/settings#s=system');
  const dlg = ui.locator('#bundleDlg');
  const ok = dlg.locator('.bc-btns').getByRole('button', { name: '가져오기' });
  const item = ui.locator('#skillList .it', { has: ui.locator('b', { hasText: new RegExp(`^${name}$`) }) });

  try {
    await expect(ui.locator('#bundleFile')).toBeAttached();
    await pickBundle(ui, bundle);
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('#bcCount')).toContainText('스킬 1');
    await expect(dlg.locator('#bcCount')).toContainText('MCP 서버 0');
    await expect(dlg.locator('#bcWarn')).toBeHidden();
    await expect(dlg.locator('#bcStdio')).toBeHidden();
    await expect(dlg.locator('#bcAckRow')).toBeHidden();
    await expect(ok).toBeEnabled();
    await shot(page, testInfo, 'dialog-no-stdio');

    await ok.click();
    await expect(dlg).toBeHidden();
    await ui.locator('.snav a[data-sec="skills"]').click();
    await expect(item).toBeVisible();
    await expect(item).toContainText('QA 묶음 스킬');
    await shot(page, testInfo, 'skill-imported');
  } finally {
    await page.request.post(`/api/skills/delete?name=${encodeURIComponent(name)}`);
  }
  expect(errors).toEqual([]);
});

test('TC-025 390px: 확인 창 가로 넘침 0, 버튼이 보인다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const name = `qa-mcp-m-${Date.now().toString(36)}`;
  const longArg = 'x'.repeat(200);
  const bundle = {
    format: BUNDLE_FORMAT,
    mcpServers: [{ name, type: 'stdio', command: 'node', args: `--long\n${longArg}`, enabled: true }],
  };
  await page.setViewportSize({ width: 390, height: 844 });
  const ui = await openScreen(page, '/settings#s=system');
  const dlg = ui.locator('#bundleDlg');
  const cancel = dlg.locator('.bc-btns').getByRole('button', { name: '취소' });
  const ok = dlg.locator('.bc-btns').getByRole('button', { name: '가져오기' });

  await pickBundle(ui, bundle);
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('#bcStdio')).toContainText(name);
  await expect(cancel).toBeInViewport();
  await expect(ok).toBeInViewport();
  const overflow = await dlg.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const inner = Array.from(el.querySelectorAll('*')).some((c) => c.getBoundingClientRect().right > box.right + 1);
    return { dialog: el.scrollWidth - el.clientWidth, inner, withinViewport: box.right <= window.innerWidth + 1 };
  });
  expect(overflow.dialog).toBeLessThanOrEqual(1);
  expect(overflow.inner).toBe(false);
  expect(overflow.withinViewport).toBe(true);
  await shot(page, testInfo, 'dialog-390');

  await cancel.click();
  await expect(dlg).toBeHidden();
  expect(await mcpNames(page)).not.toContain(name);
  await shot(page, testInfo, 'cancelled-390');
  expect(errors).toEqual([]);
});

test('TC-025 일부가 거부된 묶음도 들어간 것은 화면에 보인다(가려 둔 스킬 카드·연동 카드가 다시 읽는다)', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const skill = `qa-partial-${Date.now().toString(36)}`;
  const mcp = `qa-secret-${Date.now().toString(36)}`;
  const bundle = {
    format: BUNDLE_FORMAT,
    skills: [{ name: skill, description: 'QA 일부 거부 묶음', body: '- QA', enabled: true }],
    // 비밀값을 그대로 담은 헤더는 서버가 거부한다(자리표시자 ${ENV} 만 받는다)
    mcpServers: [{ name: mcp, type: 'http', url: 'http://127.0.0.1:9/mcp', headers: 'Authorization: Bearer literal-secret', enabled: true }],
  };
  // 스킬 구획을 먼저 열어 스킬 카드를 그려 둔다 — 시스템 구획으로 옮겨도 지우지 않고 가려 둔다
  const ui = await openScreen(page, '/settings#s=skills');
  const item = ui.locator('#skillList .it', { has: ui.locator('b', { hasText: new RegExp(`^${skill}$`) }) });
  const isGet = (path: string) => (r: { url(): string; method(): string }) => r.method() === 'GET' && new URL(r.url()).pathname === path;
  try {
    await expect(ui.locator('#skillList .it').first()).toBeVisible();
    await expect(item).toHaveCount(0);
    // 문서를 새로 읽지 않았다는 표식(가져온 뒤에도 남아 있어야 한다)
    await page.evaluate(() => ((window as unknown as { __qaSameDoc: boolean }).__qaSameDoc = true));
    await ui.locator('.snav a[data-sec="system"]').click();
    await expect(ui.locator('.ssec[data-sec="skills"]')).toBeHidden();
    await expect(ui.locator('#bundleFile')).toBeAttached();
    await expect(ui.locator('#platPorts .plat').first()).toBeVisible();
    await pickBundle(ui, bundle);
    // 가져오면 그려 둔 카드가 모두 다시 읽는다 — 가려 둔 스킬 카드와 같은 구획의 연동 카드
    const skillsReread = page.waitForRequest(isGet('/api/skills'), { timeout: 10_000 });
    const portsReread = page.waitForRequest(isGet('/api/platform'), { timeout: 10_000 });
    await ui.locator('#bundleDlg .bc-btns').getByRole('button', { name: '가져오기' }).click();
    await expect(ui.locator('.toast.err').last()).toBeVisible();
    await skillsReread;
    await portsReread;
    // ok=false 여도 스킬은 들어갔다 — 스킬 구획으로 돌아가면(다시 그리지 않는다) 목록에 보인다
    await ui.locator('.snav a[data-sec="skills"]').click();
    await expect(item).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __qaSameDoc?: boolean }).__qaSameDoc)).toBe(true);
    expect(await mcpNames(page)).not.toContain(mcp);
    await shot(page, testInfo, 'partial-import-reloaded');
  } finally {
    await page.request.post(`/api/skills/delete?name=${encodeURIComponent(skill)}`);
    await page.request.post(`/api/mcp-servers/delete?name=${encodeURIComponent(mcp)}`);
  }
  expect(errors).toEqual([]);
});
