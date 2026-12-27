import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkdockStore, visibleColors } from '../core.js';

function fixture(initial = {}) {
  let state = initial;
  const store = { get: () => state, set: async value => { state = structuredClone(value); } };
  return { manager: new WorkdockStore(store), store };
}

test('legacy colors migrate by unambiguous native environment only, without modifying native state', async () => {
  const paths = { a: '/a', b: '/b', c: '/b', d: '/d', e: '/e', f: '/f' };
  const registry = {
    list: () => Object.keys(paths).map(id => ({ id, defaultEnvironmentId: id })),
    environments: { mainDirectory: id => paths[id] },
  };
  const projects = [
    { id: 'a', primary: '/a', sessionRoots: ['/a'] },
    { id: 'b', primary: '/b', sessionRoots: ['/b'] },
    { id: 'd', primary: '/d', sessionRoots: ['/d'] },
    { id: 'e', primary: '/e', sessionRoots: ['/e'] },
    { id: 'e2', primary: '/gone', sessionRoots: ['/e'] },
    { id: 'f', primary: '/old', sessionRoots: ['/f'] },
  ];
  const colors = { 'workspace:d': 'red', 'session:s': 'purple', ...Object.fromEntries(projects.map(p => [`project:${p.id}`, 'blue'])) };
  const { manager, store } = fixture({ projects, colors });
  await manager.migrateColors(registry);
  assert.deepEqual(visibleColors(store.get().colors), { 'workspace:a': 'blue', 'workspace:d': 'red', 'workspace:f': 'blue', 'session:s': 'purple' });
  await manager.setColor({ target: 'workspace', id: 'a', color: null });
  await new WorkdockStore(store).migrateColors(registry);
  assert.equal(store.get().colors['workspace:a'], undefined);
  assert.equal(store.get().colors['project:a'], 'blue');
  assert.deepEqual(store.get().projects, projects);
});

test('session and workspace labels persist independently, validate colors and recover after write failures', async () => {
  const { manager, store } = fixture();
  const label = (target, id, color) => manager.setColor({ target, id, color });
  await Promise.all([label('session', 's1', 'blue'), label('workspace', 'w1', 'green')]);
  const expected = { 'session:s1': 'blue', 'workspace:w1': 'green' };
  assert.deepEqual(new WorkdockStore(store).snapshot().colors, expected);
  for (const [target, id, color] of [['project', 'missing', 'red'], ['session', 's1', '#fff'], ['session', '', 'red'], ['unknown', 's1', 'red'], ['session', 's1', undefined]]) {
    await assert.rejects(label(target, id, color));
  }
  for (const color of ['#12345g', '#12345678', 'rgb(1,2,3)', 'var(--color)', ' #123456', 123456, {}, '#123456\n']) {
    await assert.rejects(label('session', 's2', color));
    assert.deepEqual(manager.snapshot().colors, expected);
  }
  const write = store.set;
  store.set = async () => { throw Error('disk full'); };
  await assert.rejects(label('workspace', 'w1', 'purple'), /disk full/);
  assert.deepEqual(manager.snapshot().colors, expected);
  store.set = write;
  await label('workspace', 'w1', '#Aa12F0');
  await manager.forgetSession('s1');
  assert.deepEqual(manager.snapshot().colors, { 'workspace:w1': '#aa12f0' });
});
