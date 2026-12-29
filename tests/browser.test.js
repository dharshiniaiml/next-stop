// Runs the real app in Chrome. Set CHROME_PATH to use an installed browser.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
let server, browser, url;
before(async () => {
  server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/$/, '/index.html');
    try { const body = await readFile(new URL(`..${path}`, import.meta.url)); res.writeHead(200, { 'content-type': types[path.split('.').pop()] ?? 'text/plain' }).end(body); } catch { res.writeHead(404).end(); }
  }).listen(0);
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
});
after(async () => { await browser.close(); server.close(); });

async function open(options = {}, path = '#list') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, ...options });
  await context.route(/fonts\.g/, r => r.abort());
  const page = await context.newPage(); page.problems = [];
  page.on('pageerror', e => page.problems.push(e.message));
  await page.goto(url + path); await page.waitForSelector('#title');
  return page;
}

test('keyboard only: add, search, open, edit, undo, and survive a refresh', async () => {
  const page = await open();
  await page.keyboard.press('c');
  await page.keyboard.type('Zeta Works'); await page.keyboard.press('Tab'); await page.keyboard.type('Tester'); await page.keyboard.press('Enter');
  await page.waitForSelector('text=Added Zeta Works');
  await page.keyboard.press('/'); await page.keyboard.type('zeta');
  assert.equal(await page.locator('.row').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
  await page.locator('#title').focus(); await page.keyboard.press('j'); await page.keyboard.press('Enter');
  await page.waitForSelector('h1:has-text("Zeta Works")');
  await page.locator('#stop-hr').focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.line .now').innerText(), 'HR round');
  await page.locator('#title').focus(); await page.keyboard.press('Control+z');
  assert.equal(await page.locator('.line .now').innerText(), 'Saved');
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(150); await page.reload(); await page.waitForSelector('#title');
  assert.equal(await page.locator('.line .now').innerText(), 'HR round');
  assert.deepEqual(page.problems, []);
});

test('empty form shows errors and keeps what was typed', async () => {
  const page = await open();
  await page.click('.add'); await page.fill('#n-role', 'Analyst'); await page.press('#n-role', 'Enter');
  assert.equal(await page.locator('#n-company-error').innerText(), 'Enter the company name.');
  assert.equal(await page.inputValue('#n-role'), 'Analyst');
  await page.keyboard.press('Escape'); await page.keyboard.press('c');
  assert.equal(await page.inputValue('#n-role'), 'Analyst');
});

test('typed HTML is shown as text and never runs', async () => {
  const page = await open();
  await page.click('.add'); await page.fill('#n-company', '<img src=x onerror="window.hacked=1">'); await page.fill('#n-role', 'x'); await page.press('#n-role', 'Enter');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.locator('main img').count(), 0);
});

test('a card can be dragged to another stage', async () => {
  const page = await open({}, '#board');
  await page.locator('.card', { hasText: 'Amazon' }).dragTo(page.locator('[data-stage=applied].column h2'));
  assert.equal(await page.locator('[data-stage=applied].column .card', { hasText: 'Amazon' }).count(), 1);
  assert.deepEqual(page.problems, []);
});

test('moving from field to field keeps focus and saves', async () => {
  const page = await open();
  await page.click('.row-name'); await page.fill('#f-nextStep', 'Group discussion'); await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-nextDate');
  await page.fill('#f-package', 'lots'); await page.click('#new-task');
  assert.match(await page.locator('#f-package-error').innerText(), /Package must be a number/);
  assert.equal(await page.inputValue('#f-package'), 'lots');
  await page.keyboard.press('Escape'); await page.evaluate(() => { location.hash = 'profile'; });
  await page.fill('#p-cgpa', '78'); await page.fill('#p-backlogs', '0'); await page.click('button.main');
  assert.equal(await page.locator('#p-cgpa-error').count(), 1);
  assert.equal(await page.inputValue('#p-cgpa'), '78');
  await page.fill('#p-cgpa', '7.8'); await page.click('button.main');
  await page.evaluate(() => { location.hash = 'list'; });
  assert.equal(await page.locator('.row', { hasText: 'Amazon' }).locator('.fit.no').count(), 1);
});

test('two tabs stay in step', async () => {
  const page = await open(), other = await page.context().newPage();
  await other.goto(`${url}#list`); await other.waitForSelector('.row');
  await page.locator('.row', { hasText: 'Amazon' }).locator('select').selectOption('offer');
  await other.locator('.group:has(h2:text("Offers")) .row', { hasText: 'Amazon' }).waitFor({ timeout: 3000 });
});

test('no sideways scroll at phone, tablet and desktop widths', async () => {
  for (const width of [360, 375, 768, 1024, 1440]) {
    const page = await open({ viewport: { width, height: 800 } });
    const id = await page.locator('[data-row]').first().getAttribute('href');
    for (const hash of ['#home', '#list', '#board', id, '#profile', '#drive-missing']) {
      await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(60);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(extra <= 0, `${hash} at ${width}px is ${extra}px too wide`);
    }
    await page.context().close();
  }
});

test('dashboard: slider, funnel, calendar and tasks all respond', async () => {
  const page = await open({}, '');
  const line = page.locator('[data-key=cgpa] > p').first();
  await page.locator('#what-if').fill('6'); const low = await line.innerText();
  await page.locator('#what-if').fill('9'); assert.notEqual(await line.innerText(), low);
  assert.match(await line.innerText(), /9 of 9 open drives, up to ₹18 LPA/);
  await page.click('#save-cgpa'); await page.waitForSelector('.saved');
  const before = Number(await page.locator('#figure-tasks b').innerText());
  await page.locator('.todo input').first().click(); await page.waitForTimeout(50);
  assert.equal(Number(await page.locator('#figure-tasks b').innerText()), before - 1);
  await page.locator('.cal [aria-pressed=true]').focus(); await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('.day-list').innerText(), /Zoho/);
  await page.click('.day-list button'); assert.notEqual(await page.inputValue('#n-nextDate'), '');
  await page.fill('#n-company', 'Siemens'); assert.equal(await page.inputValue('#n-sector'), 'Engineering');
  await page.keyboard.press('Escape');
  await page.click('[data-do=reached][data-stage=hr]'); await page.waitForSelector('.row');
  assert.equal(await page.locator('.row').count(), 2);
  await page.reload(); await page.waitForSelector('.row'); assert.equal(await page.locator('.row').count(), 2);
  assert.deepEqual(page.problems, []);
});
