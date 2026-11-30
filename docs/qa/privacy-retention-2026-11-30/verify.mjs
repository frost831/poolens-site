import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { stage } from '../../../tools/stage-public-assets.mjs';
import { startFaqPreview } from '../../../tools/preview-splashlens-faq.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const label = process.env.SPLASHLENS_POLICY_QA_LABEL || 'candidate';
assert.match(label, /^[a-z0-9-]+$/);
const out = path.resolve(process.env.SPLASHLENS_POLICY_QA_DIR || path.join(site, '_deploy/privacy-qa'), label);
await fs.mkdir(out, { recursive: true });
let preview, output, browser;
const results = [];
try {
  let base = process.env.SPLASHLENS_POLICY_QA_BASE;
  if (!base) {
    ({ output } = await stage());
    preview = await startFaqPreview({ output, port: 0 });
    base = preview.origin;
  }
  const articles = JSON.parse(await fs.readFile(path.join(site, 'functions/_shared/faq-articles.json'), 'utf8'));
  const expected = articles.find(a => a.id === 'privacy-help');
  const reply = await fetch(base + '/api/faq-chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ question: 'What happens to my scan photos?' }),
  });
  assert.equal(reply.status, 200);
  const body = await reply.json();
  assert.equal(body.articleId, expected.id);
  assert.equal(body.answer, expected.answer);
  assert.equal(body.source, expected.source);
  assert.match(body.answer, /immediate deletion is not guaranteed/);
  browser = await chromium.launch();
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844], ['compact', 320, 568]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    const response = await page.goto(base + '/privacy');
    assert.equal(response.status(), 200);
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /there is no account system|Never leaves your device|beyond the immediate API response processing/);
    assert.match(text, /optional account-backed workflows can store server data/);
    assert.match(text, /does not promise immediate deletion by the provider/);
    const overflow = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      nodes: [...document.querySelectorAll('body *')].map(el => ({ tag: el.tagName, cls: el.className,
        right: el.getBoundingClientRect().right, text: el.textContent.trim().slice(0, 70) }))
        .filter(el => el.right > innerWidth + 1).slice(0, 8) }));
    assert.ok(overflow.scrollWidth <= width + 1, name + ' overflow: ' + JSON.stringify(overflow));
    if (width < 769) {
      for (const selector of ['.sl-nav-mobile > summary', '.sl-nav-lang > summary', '.sl-nav-cta']) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, selector + ' must remain reachable');
      }
      await page.locator('.sl-nav-mobile > summary').click();
      const menu = page.locator('.sl-nav-mobile .sl-nav-menu-panel');
      assert.ok(await menu.isVisible());
      const box = await menu.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height);
      await page.keyboard.press('Escape');
      assert.equal(await menu.isVisible(), false);
    }
    const section = page.locator('.policy-section').filter({ has: page.getByRole('heading', { name: '6. Online AI Scanner', exact: true }) });
    await section.scrollIntoViewIfNeeded();
    const provider = section.getByRole('link', { name: "Anthropic's commercial API retention policy" });
    assert.equal(await provider.getAttribute('href'), 'https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data');
    await section.evaluate(el => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - 76)));
    await page.screenshot({ path: path.join(out, 'ai-retention-' + name + '.png') });
    if (width < 769) {
      await section.getByText(/^Anthropic may retain API/).evaluate(el => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - 76)));
      await page.screenshot({ path: path.join(out, 'provider-retention-' + name + '.png') });
    }
    await page.goto(base + body.source);
    const cited = page.locator('#privacy-help');
    assert.equal((await cited.innerText()).trim(), expected.answer);
    assert.ok(await cited.isVisible());
    assert.deepEqual(errors, []);
    results.push({ viewport: name, width, height, result: 'PASS', citation: body.source });
    await context.close();
  }
  const receipt = { checkedAt: new Date().toISOString(), base, articleId: body.articleId, answer: body.answer, source: body.source, results };
  await fs.writeFile(path.join(out, 'results.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify(receipt, null, 2));
} finally {
  await browser?.close();
  await preview?.close();
  if (output) {
    const resolved = await fs.realpath(output);
    assert.equal(path.dirname(resolved), await fs.realpath(path.join(site, '_deploy')));
    assert.match(path.basename(resolved), /^public-/);
    await fs.rm(resolved, { recursive: true, force: true });
  }
}
