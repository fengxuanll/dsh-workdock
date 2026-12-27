import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, inject } from '../index.js';

test('release activates without commands, tools, prompt hooks or workspace writes and keeps legacy data', async () => {
  const legacy = {
    projects: [{ id: 'old', primary: 'D:/gone', folders: ['D:/gone'], sessionRoots: ['D:/gone'] }],
    bindings: { s: 'old' }, sessionDirectories: { s: { path: 'D:/gone', revision: 1 } }, movedSessions: { s: true },
    colors: { 'project:old': 'red' },
  };
  let state, route, closed = false;
  const cleanups = [];
  assert.deepEqual(inject.toSorted(), ['agents', 'connection', 'storageDomain', 'workspaceRegistry']);
  await apply({
    connection: { fetch: { register(value) { route = value; return () => { route = undefined; }; } } },
    agents: new Map(), workspaceRegistry: { list: () => [] },
    storageDomain: { open: async spec => {
      assert.equal(spec.name, 'dsh_project_manager');
      assert.equal(spec.version, 1);
      state = spec.global.schema.parse(legacy);
      return { global: { get: () => state, set: async value => { state = spec.global.schema.parse(value); } }, close: () => { closed = true; } };
    } },
    effect: fn => cleanups.push(fn()),
  });
  const post = async args => (await route.fetch(new Request('https://host/api/dsh-workdock', { method: 'POST', body: JSON.stringify({ args }) }))).json();
  try {
    assert.deepEqual((await post({ action: 'list' })).value, { colors: {}, canDeleteArchivedSessions: false });
    assert.deepEqual((await post({ action: 'set_color', target: 'session', id: 's', color: 'yellow' })).value, { colors: { 'session:s': 'yellow' } });
    assert.deepEqual(state, { ...legacy, workspaceColorsMigrated: true, colors: { ...legacy.colors, 'session:s': 'yellow' } });
  } finally { for (const cleanup of cleanups.reverse()) await cleanup(); }
  assert.equal(route, undefined);
  assert.ok(closed);
});
