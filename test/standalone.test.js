import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('release entry activates outside the workspace without node_modules or Harness packages', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dpm-standalone-'));
  try {
    await copyFile(new URL('../index.js', import.meta.url), join(dir, 'index.js'));
    await writeFile(join(dir, 'package.json'), '{"type":"module"}');
    const plugin = await import(pathToFileURL(join(dir, 'index.js')));
    const routes = [];
    const disposers = [];
    await plugin.apply({
      connection:{fetch:{register:route=>{routes.push(route);return()=>{};}}},agents:{get:()=>undefined},
      workspaceRegistry: { list: () => [], create: async () => { throw Error('Unexpected workspace creation'); } },
      storageDomain: { open: async spec => {
        assert.equal(spec.global.schema.safeParse(null).success, false);
        let state = spec.global.schema.parse(spec.global.initial);
        return { global: { get: () => state, set: async value => { state = spec.global.schema.parse(value); } }, close() {} };
      } },
      effect: fn => disposers.push(fn()),
    });
    assert.equal(routes.length, 1);
    assert.equal(routes[0].path, '/api/dsh-workdock');
    assert.deepEqual(routes[0].methods, ['POST']);
    const response = await routes[0].fetch(new Request('https://test.local/api/dsh-workdock', {
      method: 'POST', body: JSON.stringify({args: {action: 'favorite_list'}}),
    }));
    assert.deepEqual(await response.json(), {ok: true, value: {favorites: []}});
    for (const dispose of disposers) await dispose?.();
  } finally { await rm(dir, { recursive: true, force: true }); }
});
