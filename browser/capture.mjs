import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(new URL('../../pipal/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const chat = 'https://shade.test/chats/fixture';
const modules = new Map(await Promise.all(['capture.js', 'markdown.js'].map(async name => [
  '/notes/' + name, await readFile(new URL('../notes/' + name, import.meta.url), 'utf8')
])));

async function fixture(t, rows, hash) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://shade.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (modules.has(path)) return route.fulfill({ contentType: 'text/javascript', body: modules.get(path) });
    if (path !== '/chats/fixture') return route.abort();
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><header data-pipal-region="header"><h1>Fixture chat</h1></header>
        <div data-pipal-region="transcript"><div class="thread transcript-flow">${rows}</div></div>`
    });
  });
  await page.goto(chat + hash);
  return page;
}

test('captures real tool-only and mixed ranges with visible content in order', async t => {
  const page = await fixture(t, `
    <article id="message-before" data-message-id="before"><table><tr><td id="before">Before</td></tr></table></article>
    <details class="tool-activity"><summary id="single">Read</summary><pre>Hidden result</pre></details>
    <details class="tool-group"><summary id="group">2 tool calls</summary>
      <details class="tool-activity" open><summary>Hidden tool</summary><pre>Hidden group result</pre></details>
    </details>
    <section class="delegate-transcript transcript-flow">
      <article data-message-id="delegate">Delegate text</article>
    </section>
    <article id="message-selected" data-message-id="selected">
      <div class="speaker">Pipal</div>
      <p>See <a href="/guide">guide</a><span hidden>Hidden prose</span>.</p>
      <div class="actions">Copy message</div>
    </article>
    <details class="tool-group" open><summary>2 more tool calls</summary>
      <details class="tool-activity" open><summary>Output</summary><pre id="output">    first\n  second line</pre></details>
    </details>`, '#message-before');
  const clip = (from, start, to, end) => page.evaluate(async ({ from, start, to, end }) => {
    const { captureSelection } = await import('/notes/capture.js');
    const range = new Range();
    range.setStart(document.getElementById(from).firstChild, start);
    range.setEnd(document.getElementById(to).firstChild, end);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const { body, source } = captureSelection();
    return { body, source };
  }, { from, start, to, end });

  assert.deepEqual(await clip('single', 0, 'group', 12), {
    body: '**Tool:**\nRead\n\n**Tool:**\n2 tool calls',
    source: { title: 'Fixture chat', url: chat }
  });
  assert.deepEqual(await clip('output', 12, 'output', 18), {
    body: '```\nsecond\n```',
    source: { title: 'Fixture chat', url: chat }
  });
  assert.deepEqual(await clip('before', 6, 'output', 18), {
    body: [
      '**Tool:**\nRead', '**Tool:**\n2 tool calls', '**Pipal:**\nSee [guide](https://shade.test/guide).',
      '**Tool:**\n2 more tool calls\n\nOutput\n\n```\n    first\n  second\n```'
    ].join('\n\n'),
    source: { title: 'Fixture chat', url: chat + '#message-selected' }
  });
});

async function startReveal(t, fail) {
  const page = await fixture(t, `
    <button id="earlier">Load earlier messages</button>
    <details class="tool-group"><summary>Initial tools</summary></details>
    <section class="delegate-transcript transcript-flow"><button id="delegate">Load earlier messages</button></section>`,
  '#message-old');
  await page.evaluate(async fail => {
    const { revealSource } = await import('/notes/capture.js');
    const button = document.getElementById('earlier');
    button.dataset.clicks = '0';
    document.getElementById('delegate').onclick = () => { document.body.dataset.delegated = 'true'; };
    button.onclick = () => {
      const count = ++button.dataset.clicks;
      button.disabled = true;
      requestAnimationFrame(() => {
        if (!fail) button.insertAdjacentHTML('afterend', count === 1
          ? '<details class="tool-group"><summary>Earlier tools</summary></details>'
          : '<article id="message-old" data-message-id="old">Earlier prose</article>');
        button.disabled = false;
      });
    };
    revealSource();
  }, fail);
  return page;
}

test('reveal pages past initial and intermediate groups to an anchored message', async t => {
  const page = await startReveal(t, false);
  await page.waitForFunction(() => document.getElementById('message-old')?.getAnimations().length);
  assert.equal(await page.locator('#earlier').getAttribute('data-clicks'), '2');
  assert.equal(await page.locator('body').getAttribute('data-delegated'), null);
});

test('reveal clicks once when pagination fails to move the first row', async t => {
  const page = await startReveal(t, true);
  await page.waitForFunction(() => {
    const button = document.getElementById('earlier');
    return button.dataset.clicks !== '0' && !button.disabled;
  });
  // Wait through the mutation caused by re-enabling the button and another DOM change.
  await page.locator('.tool-group summary').evaluate(summary => {
    summary.append(' updated');
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.locator('#earlier').getAttribute('data-clicks'), '1');
});
