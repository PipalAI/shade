import { request } from './api.js';

/** @type {import('../../../lib/ui-extensions').UiCommand[]} */
export const noteCommands = [
  { command: '/notes', label: 'Open notes', run() { window.dispatchEvent(new Event('shade:notes')); } },
  { command: '/new-note', label: 'New note', run() { window.dispatchEvent(new Event('shade:new-note')); } }
];

export async function searchNotes(query) {
  const term = query.trim().toLocaleLowerCase();
  if (!term || term.startsWith('/')) return [];
  const { notes } = await request('?q=' + encodeURIComponent(term) + '&limit=30');
  return notes.filter(note => note.title.toLocaleLowerCase().includes(term)).slice(0, 12).map(note => ({
    id: 'note-' + note.id,
    label: note.title || 'Untitled',
    run() { window.dispatchEvent(new CustomEvent('shade:note', { detail: note.id })); }
  }));
}
