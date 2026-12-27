import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { apply } from '../src/index.js';

async function harness(t) {
  let state, route;
  const workspaceRegistry = {}, agents = new Map();
  await apply({
    workspaceRegistry, agents,
    connection: { fetch: { register: value => { route = value; return () => {}; } } },
    storageDomain: { open: async spec => {
      state = spec.global.schema.parse(spec.global.initial);
      return { global: { get: () => state, set: async value => { state = spec.global.schema.parse(value); } }, close() {} };
    } },
    effect: fn => t.after(fn()),
  });
  assert.equal(route.path, '/api/dsh-workdock');
  assert.deepEqual(route.methods, ['POST']);
  const post = async (args, sessionId) => {
    const response = await route.fetch(new Request('https://host/api/dsh-workdock', {
      method: 'POST', body: JSON.stringify({ args, sessionId }),
    }));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, ...await response.json() };
  };
  return { post, agents, workspaceRegistry, state: () => state };
}

test('native session moves check ownership, restore failed transfers and accept ungrouped sessions', async t => {
  const {post,workspaceRegistry}=await harness(t);
  const source={id:'a',sessionIds:['first','s','last'],
    async detachSession(id){this.sessionIds.splice(this.sessionIds.indexOf(id),1);},
    async attachSession(id){this.sessionIds.unshift(id);},
    async insertSessionBefore(id,next){this.sessionIds.shift();this.sessionIds.splice(this.sessionIds.indexOf(next),0,id);}};
  const target={id:'b',sessionIds:[],async attachSession(){throw Error('write failed');}};
  workspaceRegistry.list=()=>[source,target];
  workspaceRegistry.resolveBySession=id=>workspaceRegistry.list().find(w=>w.sessionIds.includes(id));
  const args={action:'move_session',fromWorkspaceId:'a',workspaceId:'b'};
  assert.equal((await post(args,'s')).ok,false);
  assert.deepEqual(source.sessionIds,['first','s','last']);
  target.attachSession=source.attachSession;
  assert.equal((await post(args,'s')).ok,true);
  assert.deepEqual(source.sessionIds,['first','last']);
  assert.equal((await post(args,'s')).ok,false);
  assert.equal((await post({...args,fromWorkspaceId:null},'new')).ok,true);
  assert.deepEqual(target.sessionIds,['new','s']);
});

test('native deletion handles selected archived roots, descendants, restored sessions, active agents and failures', async t => {
  const { post, workspaceRegistry, agents, state } = await harness(t);
  const deletion = { action: 'delete_archived_sessions', sessionIds: ['a', 'a', 'child', 'restored', 'running', 'locked'] };
  assert.equal((await post(deletion)).status, 501);
  const calls = [];
  Object.assign(workspaceRegistry, {
    archivedSessionIds: ['a', 'child', 'restored', 'running', 'locked'],
    async deleteSession(id) {
      calls.push(id);
      if (id === 'locked') throw Error('already owned');
      this.archivedSessionIds = this.archivedSessionIds.filter(key => key !== 'restored');
      return id === 'a' ? ['a', 'child'] : [id];
    },
  });
  agents.set('running', { status: 'running' });
  for (const id of new Set(deletion.sessionIds)) await post({ action: 'set_color', target: 'session', id, color: 'red' });
  assert.equal((await post({ action: 'list' })).value.canDeleteArchivedSessions, true);
  assert.equal((await post({ ...deletion, sessionIds: [] })).status, 400);
  assert.equal((await post({ ...deletion, action: 'delete_session' })).status, 400);
  assert.equal((await post(deletion, 'chat')).status, 400);
  assert.deepEqual(calls, []);
  const { value } = await post(deletion);
  assert.deepEqual(calls, ['a', 'locked']);
  assert.deepEqual(value.deletedSessionIds, ['a', 'child']);
  assert.deepEqual(value.skippedSessionIds, ['restored']);
  assert.deepEqual(value.failures.map(f => f.sessionId), ['running', 'locked']);
  assert.deepEqual(state().colors, { 'session:restored': 'red', 'session:running': 'red', 'session:locked': 'red' });
  const one = { action: 'delete_session', sessionIds: ['restored'] };
  agents.set('restored', { status: 'idle', phase: { kind: 'idle' }, inbox: { nextTurn: ['pending'], nextStep: [] } });
  assert.equal((await post(one)).value.failures.length, 1);
  agents.get('restored').inbox.nextTurn = [];
  assert.deepEqual((await post(one)).value, { deletedSessionIds: ['restored'], skippedSessionIds: [], failures: [] });
  assert.deepEqual(calls, ['a', 'locked', 'restored']);
});

test('background labels accept native workspace and session targets only', async t => {
  const { post, state } = await harness(t);
  for (const target of ['workspace', 'session']) {
    const args = { action: 'set_color', target, id: 'native', color: '#FF8800' };
    assert.equal((await post(args)).value.colors[`${target}:native`], '#ff8800');
    assert.equal((await post({ action: 'list' })).value.colors[`${target}:native`], '#ff8800');
    assert.equal((await post({ ...args, color: null })).status, 200);
    for (const color of ['#fff', '#12345g', '#12345678', '#123456\n', 'rgb(1,2,3)', 'var(--color)', 123456, {}, undefined]) {
      assert.equal((await post({ ...args, color })).status, 400);
    }
    assert.equal((await post({ ...args, target: 'project' })).status, 400);
  }
  assert.deepEqual(state().colors, {});
  assert.equal((await post({ action: 'list', extra: 'x'.repeat(131073) })).status, 413);
});

const connectionModule = process.env.DSH_INSTALL_DIR && process.versions.electron
  ? pathToFileURL(join(process.env.DSH_INSTALL_DIR, '../dsh-client-connection/lib/index.js'))
  : new URL('../.reference/runtime/node_modules/@deepseek-ai/dsh-client-connection/lib/index.js', import.meta.url);
test('actual Harness Connection admits background routes only for the authenticated owner peer', {
  skip: !await access(connectionModule).then(() => true, () => false),
}, async () => {
  const { HostConnectionService } = await import(connectionModule);
  let called = 0;
  const handler = HostConnectionService.prototype.createSharedFetchHandler.call({
    fetchRoutes: new Map([['/api/dsh-workdock', { methods: new Set(['POST']), requestBody: 'buffered', fetch: async () => { called++; return Response.json({ ok: true }); } }]]), interceptors: new Map(),
  }, '/api');
  const request = new Request('https://host/api/dsh-workdock', { method: 'POST' });
  assert.equal((await handler.fetch(request, { principal: { kind: 'guest' } })).status, 403);
  assert.equal(called, 0);
  assert.equal((await handler.fetch(request, { principal: { kind: 'owner' } })).status, 200);
  assert.equal(called, 1);
});
