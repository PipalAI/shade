import assert from 'node:assert/strict';
import test from 'node:test';
import { highlight, renderMarkdown, toMarkdown } from '../notes/markdown.js';

function element(name, children, attributes = {}) {
  return {
    nodeName: name,
    nodeType: 1,
    childNodes: children.map(child => typeof child === 'string' ? { nodeType: 3, nodeValue: child } : child),
    getAttribute: key => attributes[key] ?? null
  };
}

test('captures Pipal task glyphs as editable Markdown checkboxes', () => {
  const list = element('ul', [
    element('li', ['☑ Done']),
    element('li', [element('p', ['☐ ', element('strong', ['Next'])])]),
    element('li', ['Mention ☑ inline'])
  ]);
  const markdown = toMarkdown(list);
  assert.equal(markdown, '- [x] Done\n- [ ] **Next**\n- Mention ☑ inline');
  assert.match(renderMarkdown(markdown), /<input type="checkbox" data-line="0" checked>/);
});

test('captures the task state when the selection starts inside its label', () => {
  const list = element('li', ['☐ literal ☐ character']);
  const from = list.childNodes[0].nodeValue.lastIndexOf('☐');
  assert.equal(toMarkdown(list, { text: (node, end) => node.nodeValue.slice(from, end) }), '- [ ] ☐ character');
});

test('keeps literal glyphs following checkbox inputs in full and partial selections', () => {
  const list = element('li', [element('input', [], { type: 'checkbox', checked: '' }), '☐ one or ☑ two']);
  assert.equal(toMarkdown(list), '- [x] ☐ one or ☑ two');
  const from = list.childNodes[1].nodeValue.indexOf('☑');
  assert.equal(toMarkdown(list, { text: (node, end) => node.nodeValue.slice(from, end) }), '- [x] ☑ two');
});

test('keeps aligned table columns when capturing all or part of a table', () => {
  const headers = ['Left', 'Center', 'Right', 'Default'].map((name, i) =>
    element('th', [name], { align: ['left', 'center', 'right'][i] }));
  const values = ['1', '2|3', '4', '5'].map((value, i) =>
    element('td', [value], { align: ['left', 'center', 'right'][i] }));
  const table = element('table', [element('tr', headers), element('tr', values)]);
  assert.equal(toMarkdown(table),
    '| Left | Center | Right | Default |\n| :--- | :---: | ---: | --- |\n| 1 | 2\\|3 | 4 | 5 |');
  const omitted = new Set([headers[0], headers[1], values[2], values[3]]);
  assert.equal(toMarkdown(table, { skip: node => omitted.has(node) }),
    '|  |  | Right | Default |\n| :--- | :---: | ---: | --- |\n| 1 | 2\\|3 |  |  |');
});

test('renders code and emphasis inside preview link labels', () => {
  assert.equal(renderMarkdown('[`fetch`](https://example.com/a)'),
    '<p><a href="https://example.com/a" target="_blank" rel="noopener noreferrer"><code>fetch</code></a></p>');
  assert.equal(renderMarkdown('[**bold** and `code`](https://example.com)'),
    '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>bold</strong> and <code>code</code></a></p>');
});

test('keeps code literal and escapes unsafe markup in previews', () => {
  assert.equal(renderMarkdown('`[a](https://b.com)`'), '<p><code>[a](https://b.com)</code></p>');
  assert.equal(renderMarkdown('<img src=x onerror=alert(1)> [x](javascript:alert(1))'),
    '<p>&lt;img src=x onerror=alert(1)&gt; [x](javascript:alert(1))</p>');
  const html = renderMarkdown('[a](https://x.com/`c`)');
  assert.doesNotMatch(html, /[\u0001\u0002]/);
  assert.match(html, /<code>c<\/code>/);
});

test('uses matching code fences in the preview and highlighter', () => {
  const markdown = '````md\n```js\nlet a = 1;\n```\n````\nafter';
  assert.equal(renderMarkdown(markdown), '<pre><code class="language-md">```js\nlet a = 1;\n```</code></pre><p>after</p>');
  assert.equal(highlight(markdown).split('\n').at(-1), 'after');
  assert.equal(renderMarkdown('```js\nlet a = 1;\n```\nafter'),
    '<pre><code class="language-js">let a = 1;</code></pre><p>after</p>');
});
