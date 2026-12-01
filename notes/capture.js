import { toMarkdown } from './markdown.js';

const region = '[data-pipal-region="transcript"]';
const skip = '.speaker,.actions,.code-bar,.visually-hidden,[aria-hidden="true"],.delegate-transcript';
const rows = 'article[data-message-id], details.tool-activity, details.tool-group';
const mainFlow = transcript => transcript?.querySelector(':scope > .transcript-flow');

function closedDetailsBody(node) {
  const parent = node.parentElement;
  return parent?.matches('details:not([open])') && node !== parent.querySelector(':scope > summary');
}

// Keep the original ancestors so a partial selection in a code block, table
// or nested list retains its Markdown structure and fence language.
export function captureSelection() {
  const selection = document.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const transcript = document.querySelector(region);
  if (!transcript || !transcript.contains(range.startContainer) || !transcript.contains(range.endContainer)) return null;
  const flow = mainFlow(transcript);
  if (!flow) return null;
  const parts = [];
  for (const row of flow.children) {
    if (!row.matches(rows) || !range.intersectsNode(row)) continue;
    // Touching a row at a range endpoint can leave Markdown structure (such
    // as an empty table cell) even when none of its content was selected.
    let hasContent = false;
    const text = toMarkdown(row, {
      skip: node => {
        if (!range.intersectsNode(node) || node.matches(skip) || closedDetailsBody(node)) return true;
        const { display, visibility } = getComputedStyle(node);
        if (display === 'none' || visibility !== 'visible') return true;
        if (node.matches('img,hr')) hasContent = true;
        return false;
      },
      text: (node, end = node.length) => {
        if (!range.intersectsNode(node) || closedDetailsBody(node)) return '';
        const selected = node.nodeValue.slice(node === range.startContainer ? range.startOffset : 0,
          node === range.endContainer ? Math.min(end, range.endOffset) : end);
        if (selected.trim()) hasContent = true;
        return selected;
      },
      url: href => {
        try {
          const url = new URL(href, location.href);
          return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
        } catch { return null; }
      }
    });
    if (!hasContent || !text.trim()) continue;
    const id = row.dataset.messageId;
    const name = id ? row.querySelector('.speaker')?.textContent.trim() || 'Message' : 'Tool';
    parts.push({ text, name, id });
  }
  if (!parts.length) return null;
  const source = new URL(location.href);
  const anchored = parts.find(part => part.id);
  source.hash = anchored ? 'message-' + anchored.id : '';
  const title = document.querySelector('[data-pipal-region="header"] h1')?.textContent || 'Conversation';
  const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
  const last = rects.at(-1);
  if (!last || last.bottom < 0 || last.top > innerHeight) return null;
  return {
    body: parts.length === 1 ? parts[0].text : parts.map(p => '**' + p.name + ':**\n' + p.text).join('\n\n'),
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
  const isCurrent = () => location.hash === hash && location.pathname === path;
  let requestedRow;
  let scheduled = 0;
  const observer = new MutationObserver(() => {
    if (!scheduled) scheduled = requestAnimationFrame(find);
  });
  const stop = () => { observer.disconnect(); cancelAnimationFrame(scheduled); clearTimeout(timeout); };
  function find() {
    scheduled = 0;
    if (!isCurrent()) return stop();
    const target = document.getElementById(hash.slice(1));
    if (target) {
      observer.disconnect();
      scheduled = requestAnimationFrame(() => {
        stop();
        if (!isCurrent() || !target.isConnected) return;
        target.scrollIntoView({ block: 'center' });
        target.animate([{ outline: '2px solid var(--pipal-accent)' }, { outline: '2px solid transparent' }], { duration: 1900 });
      });
      return;
    }
    const button = mainFlow(document.querySelector(region))?.querySelector(':scope > button');
    if (button?.textContent.trim() !== 'Load earlier messages' || button.disabled) return;
    // Pipal keys each row, including tool groups. Changes within a row leave
    // its element in place, while prepending older rows changes the first one.
    const first = button.nextElementSibling;
    if (first === requestedRow) return;
    requestedRow = first;
    button.click();
  }
  const timeout = setTimeout(stop, 30000);
  observer.observe(document.querySelector(region) ?? document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
  scheduled = requestAnimationFrame(find);
  return stop;
}
