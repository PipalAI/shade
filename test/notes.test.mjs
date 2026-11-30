import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import shade from '../host/notes.mjs';

function notebook(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'shade-notes-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  function connect() {
    const extension = shade({ dataDir });
    return async (method, suffix = '', data) => {
      const url = new URL('https://pipal.example/sub/api/v1/extensions/shade/notes' + suffix);
      const request = new Request(url, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      const response = await extension.fetch(request, '/notes' + suffix.split('?')[0]);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      return { status: response.status, data: await response.json() };
    };
  }
  return { dataDir, connect, call: connect() };
}

test('one private SQLite file persists notes across clients and lazy startup', async t => {
  const { dataDir, connect, call } = notebook(t);
  assert.deepEqual(readdirSync(dataDir), []);
  const source = { url: 'https://pipal.example/sub/chats/123#msg-2', title: '  Daily\n review ' };
  const body = '# **Release** plan\r\n\n- [x] test [v2](https://example.com)\0';
  const { status, data: saved } = await call('POST', '', { body, source });
  assert.equal(status, 201);
  assert.equal(saved.title, 'Release plan');
  assert.equal(saved.snippet, 'test v2');
  assert.equal(saved.body, body.replace('\r\n', '\n').replace('\0', ''));
  assert.deepEqual(saved.source, { ...source, title: 'Daily review' });
  assert.deepEqual((await connect()('GET', '/' + saved.id)).data, saved);
  assert.equal(statSync(join(dataDir, 'notes.sqlite')).mode & 0o777, 0o600);
  assert.ok(readdirSync(dataDir).every(file => file.startsWith('notes.sqlite')));
});

test('search requires every literal term, ranks title matches, and returns light summaries', async t => {
  const { call } = notebook(t);
  const a = (await call('POST', '', { body: 'Plan for launch\n100%_done' })).data;
  const b = (await call('POST', '', { body: 'Checklist\n100%_done', pinned: true,
    source: { url: 'https://pipal.example/sub/chats/123', title: 'Launch plan' } })).data;
  await call('POST', '', { body: 'Plan for later\n100AXdone' });
  const result = (await call('GET', '?q=plan%20100%25_done')).data;
  assert.equal(result.total, 3);
  assert.deepEqual(result.notes.map(row => row.id), [a.id, b.id]);
  assert.ok(result.notes.every(row => !Object.hasOwn(row, 'body')));
  assert.equal((await call('GET', '?limit=1')).data.notes[0].id, b.id);
  assert.equal((await call('GET', '?limit=oops')).status, 400);
});

test('create retry is idempotent and stale writers receive the latest version', async t => {
  const { call, connect } = notebook(t);
  const id = randomUUID();
  const route = '/' + id;
  const draft = { id, body: 'Local' };
  const created = await call('POST', '', draft);
  assert.equal(created.status, 201);
  assert.deepEqual(await connect()('POST', '', draft), { status: 200, data: created.data });
  assert.equal((await call('GET')).data.total, 1);
  const pinned = (await call('PATCH', route, { version: 1, pinned: true })).data;
  assert.equal(pinned.version, 2);
  assert.equal(pinned.updated_at, created.data.updated_at);
  for (const stale of [
    await call('PATCH', route, { version: 1, body: 'Other tab' }),
    await call('DELETE', route + '?version=1'),
    await call('POST', '', { id, body: 'Other tab' })
  ]) {
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.data.note, pinned);
  }
  const edited = (await call('PATCH', route, { version: 2, body: 'Other tab' })).data;
  assert.equal(edited.body, 'Other tab');
  assert.equal(edited.version, 3);
  assert.equal(edited.pinned, true);
});

test('delete hides a note, undo preserves it, and old trash expires', async t => {
  const { call, connect, dataDir } = notebook(t);
  const draft = { id: randomUUID(), body: 'Undo me' };
  const note = (await call('POST', '', draft)).data;
  const route = '/' + note.id;
  assert.equal((await call('DELETE', route + '?version=1')).status, 200);
  assert.equal((await call('GET', route)).status, 404);
  assert.equal((await call('GET')).data.total, 0);
  assert.equal((await call('POST', '', draft)).status, 409);
  const again = (await call('POST', route + '/restore')).data;
  assert.deepEqual(again, { ...note, version: 2 });
  assert.deepEqual((await call('POST', route + '/restore')).data, again);
  assert.equal((await call('DELETE', route)).status, 200);
  const db = new DatabaseSync(join(dataDir, 'notes.sqlite'));
  try {
    db.prepare('UPDATE notes SET deleted_at = 1 WHERE id = ?').run(note.id);
    assert.equal((await connect()('POST', route + '/restore')).status, 404);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0);
  } finally { db.close(); }
});

test('reject invalid inputs before saving, including unsafe source URLs', async t => {
  const { call } = notebook(t);
  for (const data of [[], null, { id: 2 }, { body: 0 }, { pinned: 'true' },
    { source: 'invalid' }, { source: { url: 'https:///no-authority' } },
    { source: { url: 'javascript:alert(1)' } }, { source: { url: 'https://pipal.example/a b' } }]) {
    assert.equal((await call('POST', '', data)).status, 400);
  }
  assert.equal((await call('POST', '', { body: 'a'.repeat(1_000_001) })).status, 413);
  assert.equal((await call('PATCH', '/unknown1', { version: 1, body: '' })).status, 404);
  assert.equal((await call('PATCH', '/unknown1', { version: 1 })).status, 400);
  assert.equal((await call('DELETE', '/unknown1?version=-1')).status, 400);
  assert.equal((await call('PUT')).status, 405);
  assert.equal((await call('GET')).data.total, 0);
});
