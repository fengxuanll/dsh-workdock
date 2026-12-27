import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import React, {act} from 'react';
import {JSDOM} from 'jsdom';

const PAGE='dsh-workdock-projects';

async function harness(t,{setup}={}) {
  const dom=new JSDOM('<aside id="toolbar-fixture"><div class="GAkraW_root"><div class="GAkraW_sectionHeader"><span>Workspaces</span><div class="GAkraW_searchSlot"><button id="native-search">Search</button></div><div class="GAkraW_headerActions"><button id="native-view">View</button><button id="native-add" aria-label="Add workspace">Add</button></div></div></div></aside><div id="root"></div>',{url:'https://page.test/',runScripts:'outside-only'});
  const previous={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  dom.window.structuredClone=structuredClone;dom.window.confirm=()=>true;
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(document.getElementById('root'));
  const entries=new Map(),registrations=[],disposers=[],requests=[],selections=[],created=[],opened=[];
  let selected=null,dictionary;
  const snapshot={byId:{}},workspace={items:[],archivedSessionIds:[],phase:'ready',state:'idle'};
  const render=()=>root.render(React.createElement(React.Fragment,null,
    selected&&React.createElement(entries.get(`main:${selected}`)),
    React.createElement(entries.get('shell.overlay:dsh-workdock-experience'))));
  // DSH's ClientWorkspaceModel methods require their instance as receiver.
  class ListSource {
    constructor(value){this.value=value;this.listeners=new Set();}
    getSnapshot(){return this.value;}
    subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  }
  const ctx={
    effect(fn){disposers.push(fn());},
    locale:{register(_ns,values){dictionary=values.en;},bind(){return key=>dictionary[key];}},
    slots:{inject(_name,fn){fn();},register(options,component){registrations.push(options);entries.set(`${options.name}:${options.key||options.id}`,component);return()=>{};}},
    layout:{selectPanel(id){selected=id;selections.push(id);render();}},
    sessions:{list:new ListSource(snapshot),create:async args=>created.push(args)},
    workspaces:{list:new ListSource(workspace)},
    uiWorkspace:{openSession:id=>opened.push(id)},remote:{},
  };
  dom.window.fetch=async(_url,options)=>{
    const request=JSON.parse(options.body);requests.push(request);const {args}=request;
    let value={};
    if(args.action==='list'){
      value={colors:{},canDeleteArchivedSessions:typeof ctx.deleteArchived==='function'};
      if(ctx.legacyHost)delete value.canDeleteArchivedSessions;
    }
    if(args.action==='favorite_list')value={favorites:[]};
    if(args.action==='delete_archived_sessions')value=await ctx.deleteArchived(args.sessionIds);
    return {ok:true,json:async()=>({ok:true,value})};
  };
  setup?.(ctx,dom.window);
  dom.window.__ModuleLoader__={load({factory}){const plugin=factory(()=>React);assert.ok(plugin.inject.includes('layout'));plugin.apply(ctx);}};
  dom.window.eval(await readFile(new URL('../client.js',import.meta.url),'utf8'));
  t.after(async()=>{await act(async()=>{root.unmount();for(const dispose of disposers)dispose?.();});dom.window.close();for(const [key,value]of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  await act(async()=>render());
  const button=(text,scope=document)=>{const node=[...scope.querySelectorAll('button')].find(b=>b.textContent===text);assert.ok(node,`Missing button ${text}`);return node;};
  const click=async(text,scope)=>act(async()=>button(text,scope).click());
  const change=async(label,value)=>act(async()=>{const node=document.querySelector(`select[aria-label="${label}"]`);assert.ok(node,`Missing select ${label}`);node.value=String(value);node.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
  const input=async(node,value)=>act(async()=>{assert.ok(node);Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(node,value);node.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  const open=async()=>act(async()=>ctx.layout.selectPanel(PAGE));
  return {dom,ctx,registrations,requests,selections,created,opened,button,click,change,input,open,
    dispose(){for(const fn of disposers.splice(0))fn?.();}};
}

async function archivedPage(t, setup) {
  const h=await harness(t);
  const sessions=h.ctx.sessions.list.getSnapshot();
  for(const [id,displayTitle,updatedAt,cwd,parentId] of [
    ['a','Login bug',400,'E:/two'], ['b','Login tests',200,'E:/two','parent'],
    ['c','Other login',100,'E:/two'], ['d','Workspace only',300], ['live','Not archived',500],
  ]) sessions.byId[id]={id,displayTitle,updatedAt,cwd,parentId,retainedBy:{}};
  const listeners=new Set(),calls=[];
  let workspace={phase:'ready',state:'idle',archivedSessionIds:['c','b','a','missing','d'],
    items:[{workspaceId:'native',title:'Native',sessionIds:['d']},
      {workspaceId:'p00',title:'Project 00',sessionIds:['a','b']},
      {workspaceId:'p01',title:'Project 01',sessionIds:['c']}]};
  const push=changes=>{workspace={...workspace,...changes};for(const listener of listeners)listener();};
  const remove=id=>push({archivedSessionIds:workspace.archivedSessionIds.filter(key=>key!==id)});
  h.ctx.workspaces.list={getSnapshot:()=>workspace,subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener);}};
  h.ctx.workspaces.unarchiveSession=async id=>{calls.push(id);remove(id);};
  setup?.(h.ctx,remove);
  await h.open();await h.click('Archived (5)');
  const panel=()=>document.querySelector('.dpm-archive');
  const rows=()=>[...document.querySelectorAll('.dpm-archive-list li')];
  const names=()=>rows().map(row=>row.querySelector('span').firstChild.textContent);
  const selectAll=()=>panel().querySelector('.dpm-archive-actions input');
  const check=node=>act(async()=>node.click());
  return {...h,panel,rows,names,selectAll,check,push,remove,calls};
}

test('archive view follows native workspace membership, filters only visible selections, and keeps empty workspace scope',async t=>{
  const h=await archivedPage(t);
  assert.deepEqual(h.names(),['Login bug','Workspace only','Login tests','Other login','missing']);
  assert.deepEqual(h.rows().map(row=>row.querySelector('small').textContent),['Project 00','Native','Project 00','Project 01','No workspace']);
  assert.equal(h.rows()[0].querySelector('time').dateTime,new Date(400).toISOString());
  await h.change('Sort by last update','oldest');
  assert.deepEqual(h.names(),['Other login','Login tests','Workspace only','Login bug','missing']);
  await h.check(h.rows()[0].querySelector('input'));assert.equal(h.selectAll().indeterminate,true);
  const search=value=>h.input(h.panel().querySelector('input[type=search]'),value);
  await search('  LOGIN ');assert.equal(h.names().length,3);assert.ok(h.button('Restore selected (0)').disabled);
  await h.check(h.selectAll());await h.change('Workspace','workspace:p00');
  assert.deepEqual(h.names(),['Login tests','Login bug']);assert.ok(h.button('Restore selected (0)').disabled);
  await h.check(h.selectAll());await h.click('Restore selected (2)');
  assert.deepEqual(h.calls,['b','a']);assert.ok(h.button('Archived (3)'));
  assert.equal(h.panel().querySelector('select').value,'workspace:p00');assert.equal(h.names().length,0);
  await h.click('Clear filters');assert.deepEqual(h.names(),['Other login','Workspace only','missing']);
  await h.click('Restore',h.rows()[1]);assert.deepEqual(h.calls,['b','a','d']);
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.created,[]);assert.ok(h.requests.every(req=>['list','favorite_list'].includes(req.args.action)));
  await h.click('Saved replies',document.querySelector('.dpm-tabs'));
  await act(async()=>h.push({archivedSessionIds:[]}));await h.click('Archived (0)');
  assert.match(h.panel().textContent,/No archived sessions/);
});

test('archive preview reads only visible messages, pages backwards and preserves selection without restoring',async t=>{
  const requests=[];
  const user=(seq,text,kind='user')=>({event:{seq,type:'user/message',surfaceOp:'append',data:{source:{kind},content:[{type:'text',text}]}}});
  const h=await archivedPage(t,ctx=>{
    ctx.remote.session={events:async request=>{
      requests.push(request);
      if(requests.length===2)return {ok:false};
      if(request.beforeSeq===8)return {ok:true,value:{hasMore:false,records:[user(1,'Earlier question')]}};
      return {ok:true,value:{hasMore:true,cursor:10,records:[user(8,'Current question'),user(9,'injected','notice'),
        {event:{seq:10,type:'assistant/message',surfaceOp:'append',data:{message:{content:[{type:'thinking',text:'private'},{type:'text',text:'**Answer**'}]}}}}]}};
    }};
  });
  assert.equal(requests.length,0);
  const row=h.rows()[0], check=row.querySelector('input');
  await h.check(check);await h.click('View',row);
  assert.equal(requests[0].address.sessionId,'a');
  assert.equal(requests[0].maxMessages,40);
  const chat=row.querySelector('.dpm-chat');
  assert.match(chat.textContent,/Current question.*Answer/);assert.doesNotMatch(chat.textContent,/private|injected/);
  await h.click('Load earlier messages');assert.ok(chat.querySelector('[role=alert]'));
  assert.equal(requests[1].throughSeq,10);
  await act(async()=>chat.querySelector('[role=alert] button').click());
  assert.match(chat.textContent,/Earlier question.*Current question/);
  await h.click('Collapse',row);assert.ok(check.checked);assert.equal(row.querySelector('.dpm-chat'),null);
  assert.deepEqual(h.calls,[]);assert.deepEqual(h.opened,[]);
});

test('batch restore serializes calls, skips external changes and keeps failures selected for retry',async t=>{
  const h=await archivedPage(t);
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const restore=h.ctx.workspaces.unarchiveSession;
  h.ctx.workspaces.unarchiveSession=async id=>{
    h.calls.push(id);
    if(id==='a')await gate;
    if(id==='b')throw Error('Try reconnecting');
    h.remove(id);
  };
  await h.check(h.selectAll());const batch=h.button('Restore selected (5)');
  await act(async()=>{batch.click();batch.click();});
  assert.deepEqual(h.calls,['a']);assert.match(h.panel().textContent,/Restoring 1\/5/);
  assert.ok(batch.disabled);assert.ok(h.button('Back to chat').disabled);assert.ok(h.button('Saved replies').disabled);
  await act(async()=>{h.remove('d');release();});
  assert.deepEqual(h.calls,['a','b','c','missing']);assert.deepEqual(h.names(),['Login tests']);
  assert.match(h.panel().textContent,/Restored: 3/);assert.match(h.panel().textContent,/Skipped .*: 1/);
  assert.match(h.panel().querySelector('[role=alert]').textContent,/Login tests: Try reconnecting/);
  assert.equal(h.button('Back to chat').disabled,false);
  h.ctx.workspaces.unarchiveSession=restore;await h.click('Restore selected (1)');
  assert.deepEqual(h.calls,['a','b','c','missing','b']);assert.equal(h.panel().querySelector('[role=alert]'),null);
  assert.ok(h.button('Archived (0)'));
});

test('archive distinguishes unavailable, pending and read-only states from an empty archive',async t=>{
  const h=await archivedPage(t);
  await act(async()=>h.push({phase:'pending'}));assert.match(document.body.textContent,/Loading archived sessions/);
  await act(async()=>h.push({phase:'ready',state:'error'}));assert.match(document.body.textContent,/Cannot load archived sessions/);
  delete h.ctx.workspaces.unarchiveSession;
  await act(async()=>h.push({state:'idle'}));assert.match(h.panel().textContent,/cannot restore sessions/);
  assert.ok(h.selectAll().disabled);assert.ok(h.button('Restore',h.rows()[0]).disabled);assert.deepEqual(h.calls,[]);
  assert.match(h.panel().textContent,/storage does not support safe permanent deletion/);
});

test('archive deletion requires confirmation and sends only the selected filtered IDs',async t=>{
  const h=await archivedPage(t,(ctx,remove)=>{
    ctx.deleteArchived=async ids=>{
      if(ids.includes('a'))remove('a');
      remove('c'); // Restored in another client before the Host locked the batch.
      return {deletedSessionIds:ids.filter(id=>id==='a'),failures:[{sessionId:'b',message:'Storage unavailable'}]};
    };
  });
  const prompts=[];h.dom.window.confirm=message=>{prompts.push(message);return prompts.length>1;};
  await h.click('Delete permanently',h.rows()[0]);
  assert.match(prompts[0],/Login bug.*subagent and side conversations.*cannot be undone/s);
  assert.ok(h.requests.every(req=>['list','favorite_list'].includes(req.args.action)));
  await h.input(h.panel().querySelector('input[type=search]'),'login');
  await h.check(h.selectAll());await h.click('Delete selected (3)');
  assert.match(prompts[1],/3 selected sessions.*cannot be undone/s);
  assert.deepEqual(h.requests.at(-1),{args:{action:'delete_archived_sessions',sessionIds:['a','b','c']}});
  assert.deepEqual(h.names(),['Login tests']);
  assert.match(h.panel().textContent,/Deleted: 1.*Skipped .*: 1/);
  assert.match(h.panel().querySelector('[role=alert]').textContent,/Login tests: Storage unavailable/);
  assert.ok(h.button('Delete selected (1)'));
});

test('archive prompts for a restart when an older host omits the deletion capability',async t=>{
  const h=await archivedPage(t,ctx=>{ctx.legacyHost=true;});
  assert.match(h.panel().textContent,/Fully quit and restart Harness/);
  assert.doesNotMatch(h.panel().textContent,/storage does not support safe permanent deletion/);
  assert.equal(h.panel().querySelector('.dpm-danger'),null);
  assert.equal(h.button('Restore',h.rows()[0]).disabled,false);
});

test('auto-archive previews all workspaces, validates days and runs outside the archive tab',async t=>{
  let task, ws={items:[],archivedSessionIds:[],pinnedSessionIds:[],phase:'ready',state:'idle'};
  const listeners=new Set(), archived=[];
  const h=await harness(t,{setup(ctx,browser){
    const timeout=browser.setTimeout.bind(browser);
    browser.setTimeout=(fn,ms,...args)=>{
      if(ms===0 && fn.name==='check'){task=fn;return 0;}
      return timeout(fn,ms,...args);
    };
    const updatedAt=Date.now()-15*86400000;
    const list={phase:'ready',ids:['chat'],byId:{chat:{id:'chat',displayTitle:'Test chat',running:false,blank:false,
      updatedAt,retainedBy:{},projectionValues:{sessionListMetadata:{lastPromptAt:updatedAt}}}}};
    ctx.sessions.list.getSnapshot=()=>list;
    ctx.workspaces.list={getSnapshot:()=>ws,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}};
    ctx.workspaces.archiveSession=async id=>{
      archived.push(id);ws={...ws,archivedSessionIds:[id]};for(const fn of listeners)fn();
    };
  }});
  await h.open();await h.click('Archived (0)');
  const settings=document.querySelector('.dpm-auto');
  assert.match(settings.querySelector('summary').textContent,/Off/);
  await act(async()=>settings.querySelector('summary').click());
  const input=settings.querySelector('input');assert.equal(input.value,'30');
  for(const invalid of ['','0','2.5','3651']){
    await h.input(input,invalid);assert.ok(h.button('Enable auto-archive').disabled);assert.ok(settings.querySelector('[role=alert]'));
  }
  await h.input(input,'7');assert.match(settings.textContent,/Estimated sessions to archive: 1/);
  assert.equal(task,undefined);await h.click('Enable auto-archive');
  assert.match(settings.querySelector('summary').textContent,/7 days/);
  await h.click('Saved replies',document.querySelector('.dpm-tabs'));
  await act(async()=>task());assert.deepEqual(archived,['chat']);
  await h.click('Archived (1)');assert.equal(document.querySelector('.dpm-auto input').value,'7');
  await h.input(document.querySelector('.dpm-auto input'),'90');await h.click('Save days');
  assert.match(document.querySelector('.dpm-auto summary').textContent,/90 days/);
  await h.click('Turn off auto-archive');assert.match(document.querySelector('.dpm-auto summary').textContent,/Off/);
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.created,[]);
});

test('native sidebar panel opens saved replies and leaves native workspace creation to the host',async t=>{
  const h=await harness(t);
  const add=document.getElementById('native-add');
  let clicks=0;
  add.addEventListener('click',()=>clicks++);
  await act(async()=>add.click());
  assert.equal(clicks,1);
  assert.deepEqual(h.selections,[]);
  assert.equal(document.querySelector('[role=dialog]'),null);
  await act(async()=>add.remove());
  assert.equal(document.querySelector('.dpm-workspace-add'),null);
  assert.equal(document.querySelector('.dpm-workspace-manage'),null);
  const nav=h.registrations.filter(item=>item.name==='sidebar.panellist');
  assert.deepEqual(nav.map(item=>item.id),[PAGE]);
  await act(async()=>h.ctx.layout.selectPanel(nav[0].id));
  assert.equal(document.querySelector('.dpm-page h1').textContent,'Workdock');
  assert.deepEqual(h.selections,[PAGE]);
  assert.ok(document.querySelector('.dpm-favorites'));
  assert.equal(document.querySelector('.dpm-table'),null);
  assert.deepEqual(h.created,[]);
  assert.deepEqual(h.opened,[]);
});
