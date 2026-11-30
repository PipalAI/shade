import { toMarkdown } from './markdown.js';

const region = '[data-pipal-region="transcript"]';
const skip = '.speaker,.actions,.code-bar,.visually-hidden,[aria-hidden="true"]';
const messages = '.transcript-flow > article[data-message-id]';

// Keep the original ancestors so a partial selection in a code block, table
// or nested list retains its Markdown structure and fence language.
export function captureSelection() {
  const selection = document.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const transcript = document.querySelector(region);
  if (!transcript || !transcript.contains(range.startContainer) || !transcript.contains(range.endContainer)) return null;
  const parts = [];
  for (const article of transcript.querySelectorAll(messages)) {
    if (!range.intersectsNode(article)) continue;
    const text = toMarkdown(article, {
      skip: node => !range.intersectsNode(node) || node.matches(skip),
      text: (node, end = node.length) => {
        if (!range.intersectsNode(node)) return '';
        return node.nodeValue.slice(node === range.startContainer ? range.startOffset : 0,
          node === range.endContainer ? Math.min(end, range.endOffset) : end);
      },
      url: href => {
        try {
          const url = new URL(href, location.href);
          return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
        } catch { return null; }
      }
    });
    if (text) parts.push({ text, name: article.querySelector('.speaker')?.textContent.trim(), id: article.dataset.messageId });
  }
  if (!parts.length) return null;
  const source = new URL(location.href);
  source.hash = 'message-' + parts[0].id;
  const title = document.querySelector('[data-pipal-region="header"] h1')?.textContent || 'Conversation';
  const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
  const last = rects.at(-1);
  if (!last || last.bottom < 0 || last.top > innerHeight) return null;
  return {
    body: parts.length === 1 ? parts[0].text : parts.map(p => '**' + (p.name || 'Message') + ':**\n' + p.text).join('\n\n'),
    source: { url: source.href, title },
    left: Math.max(8, Math.min(innerWidth - 110, last.right - 48)),
    top: Math.max(8, Math.min(innerHeight - 46, last.top > 42 ? last.top - 38 : last.bottom + 4))
  };
}

// A direct link can refer to an entry outside Pipal's initial transcript
// window. Read earlier pages through its existing pagination control.
export function revealSource() {
  const hash = location.hash;
  if (!/^#message-[\w.-]+$/.test(hash)) return () => {};
  const path = location.pathname;
  let earlier = null;
  let scheduled = 0;
  const observer = new MutationObserver(() => {
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(find);
  });
  const stop = () => { observer.disconnect(); cancelAnimationFrame(scheduled); clearTimeout(timeout); };
  function find() {
    if (location.hash !== hash || location.pathname !== path) return stop();
    const target = document.getElementById(hash.slice(1));
    if (target) {
      stop();
      requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'center' });
        target.animate([{ outline: '2px solid var(--pipal-accent)' }, { outline: '2px solid transparent' }], { duration: 1900 });
      });
      return;
    }
    const first = document.querySelector(messages)?.dataset.messageId;
    const button = document.querySelector('.transcript-flow > button');
    if (first && first !== earlier && button?.textContent.trim() === 'Load earlier messages' && !button.disabled) {
      earlier = first;
      button.click();
    }
  }
  const timeout = setTimeout(stop, 30000);
  observer.observe(document.querySelector(region) ?? document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
  scheduled = requestAnimationFrame(find);
  return stop;
}
