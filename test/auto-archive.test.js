import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates, createAutoArchive} from '../src/auto-archive.js';
import {archiveRows} from '../src/archive.js';

test('archive grouping follows native membership even when workspaces share a main directory', () => {
  const items = ['a','b'].map(workspaceId => ({workspaceId, title:workspaceId, path:'/same',
    defaultEnvironmentId:`env-${workspaceId}`, sessionIds:[workspaceId]}));
  const archive = {items, archivedSessionIds:['b','a','other']};
  const sessions = {byId:{a:{cwd:'/elsewhere'}, b:{cwd:'/same'}, other:{cwd:'/same'}}};
  const rows = archiveRows(archive, sessions, ()=>'Unassigned');
  assert.deepEqual(rows.map(r=>[r.group,r.label]), [['workspace:b','b'],['workspace:a','a'],['none','Unassigned']]);
});

const day = 86_400_000, now = 1_800_000_000_000;
const old = now - 31 * day;
function session(id, time = old) {
  return {id, running:false, blank:false, retainedBy:{}, updatedAt:time,
    projectionValues:{sessionListMetadata:{lastPromptAt:time}}};
}
const workspace = () => ({phase:'ready', state:'idle', pinnedSessionIds:[], archivedSessionIds:[]});

test('idle cutoff is strict and uses the newer of prompt, activity and manual restoration', () => {
  const cutoff = now - 30 * day;
  const byId = {
    before:session('before',cutoff-1), exact:session('exact',cutoff), newer:session('newer',cutoff+1),
    acknowledged:{...session('acknowledged'),updatedAt:now}, prompt:{...session('prompt',now),updatedAt:old},
    restored:session('restored'), missing:{...session('missing'),projectionValues:{}},
    unknown:session('unknown',null), invalid:session('invalid',NaN), future:session('future',now+day),
    blank:{...session('blank'),blank:true}, active:{...session('active'),running:true},
    current:{...session('current'),retainedBy:{mainView:1}}, pinned:session('pinned'), archived:session('archived'),
    child:{...session('child'),origin:'subagent'}, migrate:{...session('migrate'),formatStatus:'migration-required'},
  };
  const list = {phase:'ready', ids:Object.keys(byId), byId};
  const ws = {...workspace(),pinnedSessionIds:['pinned'],archivedSessionIds:['archived']};
  const restored = new Map([['restored',cutoff]]);
  assert.deepEqual(candidates(list,ws,30,restored,now),['before']);
  assert.deepEqual(candidates(list,ws,30,restored,now+1),['before','exact','restored']);
  for(const days of [0,-1,1.2,3651,NaN,Infinity,'1']) assert.deepEqual(candidates(list,ws,days,restored,now),[]);
  assert.deepEqual(candidates({...list,phase:'pending'},ws,30,restored,now),[]);
  assert.deepEqual(candidates(list,{...ws,state:'error'},30,restored,now),[]);
});

function harness(t) {
  t.mock.timers.enable({apis:['Date'],now});
  const list = {phase:'ready',ids:['a','b','c'],byId:{a:session('a'),b:session('b'),c:session('c')}};
  let ws = workspace(), tick, delay;
  const subscribers = new Set(), calls = [], notifications = [], saved = new Map();
  const push = changes => { ws = {...ws,...changes}; for(const fn of subscribers) fn(); };
  const browser = Object.assign(new EventTarget(), {
    navigator:{}, document:Object.assign(new EventTarget(),{visibilityState:'visible'}),
    localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
    setTimeout(fn,ms){tick=fn;delay=ms;return 1;},clearTimeout(){tick=undefined;},
  });
  const ctx = {sessions:{list:{getSnapshot:()=>list}},workspaces:{
    list:{getSnapshot:()=>ws,subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);}},
    async archiveSession(...args) {
      calls.push(args);
      push({archivedSessionIds:[...ws.archivedSessionIds,args[0]]});
    },
  }};
  function start() {
    const controller=createAutoArchive(ctx,browser,(...result)=>notifications.push(result));
    const dispose=controller.start();t.after(dispose);
    return {controller,dispose};
  }
  return {list,push,ctx,browser,calls,notifications,saved,start,subscribers,
    delay:()=>tick?delay:null,run:()=>{const fn=tick;tick=undefined;return fn();}};
}

test('disabled by default; restored sessions stay out across reload until another full idle period', async t=>{
  const h=harness(t), first=h.start();
  assert.equal(h.delay(),null);assert.equal(first.controller.configure(2.5),false);
  assert.equal(first.controller.configure(30),true);assert.equal(h.delay(),0);
  await h.run();assert.deepEqual(h.calls,[['a'],['b'],['c']]);assert.deepEqual(h.notifications,[[3,0]]);
  assert.equal(h.delay(),day/24);
  h.push({archivedSessionIds:['b','c']});first.dispose();assert.equal(h.delay(),null);
  assert.equal(h.subscribers.size,0);
  const second=h.start();assert.equal(second.controller.getSnapshot().days,30);
  await h.run();assert.equal(h.calls.length,3);
  t.mock.timers.tick(day*30);await h.run();assert.equal(h.calls.length,3);
  t.mock.timers.tick(1);await h.run();assert.deepEqual(h.calls.at(-1),['a']);assert.equal(h.calls.length,4);
  second.controller.configure(0);assert.equal(h.delay(),null);
  second.dispose();h.start();assert.equal(h.delay(),null);
});

test('restoring while disabled protects the session on enable without storing any setting in advance',async t=>{
  const h=harness(t), {controller}=h.start();
  h.push({archivedSessionIds:['a']});h.push({archivedSessionIds:[]});
  assert.equal(h.saved.size,0);
  controller.configure(7);await h.run();assert.deepEqual(h.calls,[['b'],['c']]);
});

test('rechecks after every write and never forces running work to stop',async t=>{
  const h=harness(t), {controller}=h.start();
  const native=h.ctx.workspaces.archiveSession;
  h.ctx.workspaces.archiveSession=async (...args)=>{
    await native(...args);h.list.byId.b.updatedAt=now;h.push({pinnedSessionIds:['c']});
  };
  controller.configure(30);controller.setRestoring(true);await h.run();assert.deepEqual(h.calls,[]);
  controller.setRestoring(false);await h.run();assert.deepEqual(h.calls,[['a']]);
  h.list.byId.b.updatedAt=old;h.push({pinnedSessionIds:[]});
  h.ctx.workspaces.archiveSession=async id=>{
    if(id==='b')throw Object.assign(Error('active'),{rpcError:{code:'workspace/session-active'}});
    throw Error('offline');
  };
  await h.run();assert.deepEqual(h.notifications.at(-1),[0,1]);assert.equal(h.delay(),day/24);
});

test('disabling during a scan prevents additional writes and a later timer',async t=>{
  const h=harness(t), {controller}=h.start();
  h.ctx.workspaces.archiveSession=async id=>{h.calls.push(id);controller.configure(0);};
  controller.configure(7);await h.run();assert.deepEqual(h.calls,['a']);assert.equal(h.delay(),null);
  assert.equal(controller.getSnapshot().busy,false);
});

test('storage failures and unavailable tab locks never start archiving',async t=>{
  const h=harness(t), {controller}=h.start();
  h.browser.navigator.locks={request:async (name,options,fn)=>fn(null)};
  controller.configure(7);await h.run();assert.deepEqual(h.calls,[]);
  controller.configure(0);h.browser.localStorage.setItem=()=>{throw Error('access denied');};
  assert.equal(controller.configure(7),false);assert.equal(h.delay(),null);
});
