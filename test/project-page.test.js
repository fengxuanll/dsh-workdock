import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import React, {act} from 'react';
import {JSDOM} from 'jsdom';

const PAGE='dsh-workdock-projects';
const fixtures=()=>Array.from({length:67},(_,i)=>({
  id:`p${String(i).padStart(2,'0')}`,title:`Project ${String(i).padStart(2,'0')}`,
  primary:`D:/work/${String(i).padStart(2,'0')}`,folders:[`D:/work/${String(i).padStart(2,'0')}`,`E:/REFERENCE/Group${i%3}`],
  pinned:i===66,lastUsedAt:i,sessionRoots:[],
}));

async function harness(t,{storage={},projects=fixtures(),session=true,activeProjectId=null,bindings={},setup}={}) {
  const dom=new JSDOM('<aside id="toolbar-fixture"><div class="GAkraW_root"><div class="GAkraW_sectionHeader"><span>Workspaces</span><div class="GAkraW_searchSlot"><button id="native-search">Search</button></div><div class="GAkraW_headerActions"><button id="native-view">View</button><button id="native-add" aria-label="Add workspace">Add</button></div></div></div></aside><div id="root"></div>',{url:'https://page.test/',runScripts:'outside-only'});
  const previous={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  dom.window.structuredClone=structuredClone;dom.window.confirm=()=>true;
  for(const [key,value]of Object.entries(storage))dom.window.localStorage.setItem(key,value);
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(document.getElementById('root'));
  const entries=new Map(),registrations=[],disposers=[],requests=[],selections=[],created=[],workspaceCalls=[],started=[],opened=[],events=[];
  let selected=null,dictionary,fail=null,createGate,listGate,activeSessionId=session?'s':undefined;
  const snapshot={byId:session?{s:{id:'s',retainedBy:{mainView:1}}}:{}};
  const render=()=>root.render(React.createElement(React.Fragment,null,
    React.createElement(entries.get('conversation.composer.dock:dsh-workdock-dock'),{dock:true,sessionId:activeSessionId}),
    selected&&React.createElement(entries.get(`main:${selected}`)),
    React.createElement(entries.get('shell.overlay:dsh-workdock-tree-menu')),
    React.createElement(entries.get('shell.overlay:dsh-workdock-experience'))));
  const ctx={
    effect(fn){disposers.push(fn());},
    locale:{register(_ns,values){dictionary=values.en;},bind(){return key=>dictionary[key];}},
    slots:{inject(_name,fn){fn();},register(options,component){registrations.push(options);entries.set(`${options.name}:${options.key||options.id}`,component);return()=>{};}},
    layout:{selectPanel(id){selected=id;selections.push(id);events.push('panel:'+id);render();}},
    sessions:{list:{getSnapshot:()=>snapshot,subscribe:()=>()=>{}},create:async args=>{created.push(args);events.push('create');if(createGate)await createGate;if(fail==='session')throw Error('Session creation failed');const id='new-'+created.length;events.push('created:'+id);return id;}},
    workspaces:{list:{getSnapshot:()=>({items:[]})},create:async args=>{workspaceCalls.push(args);return {workspaceId:'w'};},delete:async()=>{}},
    uiWorkspace:{startSession:id=>started.push(id),openSession(id){assert.equal(selected,null,'return to conversation before opening the created session');opened.push(id);events.push('open:'+id);}},
    remote:{directoryPicker:{pick:async()=>({ok:true,value:'D:/picked'})}},
  };
  dom.window.fetch=async(_url,options)=>{
    const request=JSON.parse(options.body);requests.push(request);const {args}=request;
    if(args.action===fail)return {ok:false,json:async()=>({ok:false,error:'Injected failure'})};
    let value={};
    if(args.action==='list'){
      value={projects,bindings,activeProjectId,directoryWarnings:[],canDeleteArchivedSessions:typeof ctx.deleteArchived==='function'};
      if(ctx.legacyHost)delete value.canDeleteArchivedSessions;
      const gate=listGate;listGate=null;if(gate)await gate;
    }
    if(args.action==='check_directories')value={directoryWarnings:[]};
    if(args.action==='save'){const project={...args};projects=projects.map(p=>p.id===args.id?project:p);value={project};}
    if(args.action==='remove')projects=projects.filter(p=>p.id!==args.id);
    if(args.action==='pin')projects=projects.map(p=>p.id===args.id?{...p,pinned:!p.pinned}:p);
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
  const search=async value=>input(document.querySelector('input[aria-label="Search projects"]'),value);
  const rows=()=>[...document.querySelectorAll('.dpm-table .dpm-card')];
  const ids=()=>rows().map(n=>n.dataset.projectId);
  const status=()=>document.querySelector('.dpm-pagination [role=status]').textContent;
  const open=async()=>act(async()=>ctx.layout.selectPanel(PAGE));
  return {dom,ctx,registrations,requests,selections,created,workspaceCalls,started,opened,events,button,click,change,input,search,rows,ids,status,open,
    setProjects(value){projects=value;},setFailure(value){fail=value;},setCreateGate(value){createGate=value;},
    setActiveProject(value){activeProjectId=value;},setListGate(value){listGate=value;},
    setSession(id){activeSessionId=id;snapshot.byId=id?{[id]:{id,retainedBy:{mainView:1}}}:{};render();},
    dispose(){for(const fn of disposers.splice(0))fn?.();}};
}

async function archivedPage(t, setup) {
  const projects=fixtures().slice(0,2);
  projects[1].sessionRoots=['E:/two'];
  const h=await harness(t,{session:false,projects,bindings:{a:'p00',parent:'p00'}});
  const sessions=h.ctx.sessions.list.getSnapshot();
  for(const [id,displayTitle,updatedAt,cwd,parentId] of [
    ['a','Login bug',400,'E:/two'], ['b','Login tests',200,'E:/two','parent'],
    ['c','Other login',100,'E:/two'], ['d','Workspace only',300], ['live','Not archived',500],
  ]) sessions.byId[id]={id,displayTitle,updatedAt,cwd,parentId,retainedBy:{}};
  const listeners=new Set(),calls=[];
  let workspace={phase:'ready',state:'idle',archivedSessionIds:['c','b','a','missing','d'],
    items:[{workspaceId:'native',title:'Native',path:'E:/native',sessionIds:['a','d']}]};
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

test('archive view follows native IDs and Workdock bindings, filters only visible selections, and keeps empty project scope',async t=>{
  const h=await archivedPage(t);
  assert.deepEqual(h.names(),['Login bug','Workspace only','Login tests','Other login','missing']);
  assert.deepEqual(h.rows().map(row=>row.querySelector('small').textContent),['Project 00','Native','Project 00','Project 01','No project']);
  assert.equal(h.rows()[0].querySelector('time').dateTime,new Date(400).toISOString());
  await h.change('Sort by last update','oldest');
  assert.deepEqual(h.names(),['Other login','Login tests','Workspace only','Login bug','missing']);
  await h.check(h.rows()[0].querySelector('input'));assert.equal(h.selectAll().indeterminate,true);
  const search=value=>h.input(h.panel().querySelector('input[type=search]'),value);
  await search('  LOGIN ');assert.equal(h.names().length,3);assert.ok(h.button('Restore selected (0)').disabled);
  await h.check(h.selectAll());await h.change('Project','project:p00');
  assert.deepEqual(h.names(),['Login tests','Login bug']);assert.ok(h.button('Restore selected (0)').disabled);
  await h.check(h.selectAll());await h.click('Restore selected (2)');
  assert.deepEqual(h.calls,['b','a']);assert.ok(h.button('Archived (3)'));
  assert.equal(h.panel().querySelector('select').value,'project:p00');assert.equal(h.names().length,0);
  await h.click('Clear filters');assert.deepEqual(h.names(),['Other login','Workspace only','missing']);
  await h.click('Restore',h.rows()[1]);assert.deepEqual(h.calls,['b','a','d']);
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.created,[]);assert.ok(h.requests.every(req=>req.args.action==='list'));
  await h.click('Projects',document.querySelector('.dpm-tabs'));
  await act(async()=>h.push({archivedSessionIds:[]}));await h.click('Archived (0)');
  assert.match(h.panel().textContent,/No archived sessions/);
});

test('archive preview reads only visible messages, pages backwards and preserves selection without restoring',async t=>{
  const requests=[];
  const user=(seq,text,kind='user')=>({event:{seq,type:'user/message',surfaceOp:'append',data:{source:{kind},content:[{type:'text',text}]}}});
  const h=await archivedPage(t,ctx=>{
    ctx.remote.session={page:async request=>{
      requests.push(request);
      if(requests.length===2)return {ok:false};
      if(request.beforeSeq===8)return {ok:true,value:{hasMore:false,records:[user(1,'Earlier question')]}};
      return {ok:true,value:{hasMore:true,records:[user(8,'Current question'),user(9,'injected','notice'),
        {event:{seq:10,type:'assistant/message',surfaceOp:'append',data:{message:{content:[{type:'thinking',text:'private'},{type:'text',text:'**Answer**'}]}}}}]}};
    }};
  });
  assert.equal(requests.length,0);
  const row=h.rows()[0], check=row.querySelector('input');
  await h.check(check);await h.click('View',row);
  assert.equal(requests[0].address.sessionId,'a');
  const chat=row.querySelector('.dpm-chat');
  assert.match(chat.textContent,/Current question.*Answer/);assert.doesNotMatch(chat.textContent,/private|injected/);
  await h.click('Load earlier messages');assert.ok(chat.querySelector('[role=alert]'));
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
  assert.match(prompts[0],/Login bug.*Only the selected sessions/s);
  assert.ok(h.requests.every(req=>req.args.action==='list'));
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

test('auto-archive previews all projects, validates days and runs outside the archive tab',async t=>{
  let task, ws={items:[],archivedSessionIds:[],pinnedSessionIds:[],phase:'ready',state:'idle'};
  const listeners=new Set(), archived=[];
  const h=await harness(t,{session:false,projects:[],setup(ctx,browser){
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
  await h.click('Projects',document.querySelector('.dpm-tabs'));
  await act(async()=>task());assert.deepEqual(archived,['chat']);
  await h.click('Archived (1)');assert.equal(document.querySelector('.dpm-auto input').value,'7');
  await h.input(document.querySelector('.dpm-auto input'),'90');await h.click('Save days');
  assert.match(document.querySelector('.dpm-auto summary').textContent,/90 days/);
  await h.click('Turn off auto-archive');assert.match(document.querySelector('.dpm-auto summary').textContent,/Off/);
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.created,[]);
});

test('native main page and sidebar entry browse without chat side effects; paging/search/sort are deterministic',async t=>{
  const h=await harness(t,{session:false});
  assert.ok(h.registrations.some(o=>o.name==='main'&&o.key===PAGE));
  assert.ok(!h.registrations.some(o=>o.name==='sidebar.panellist'&&o.id===PAGE),'no duplicate sidebar text link');
  const icon=document.querySelector('.dpm-workspace-manage');assert.ok(icon);
  assert.equal(icon.getAttribute('aria-label'),'Projects');assert.equal(icon.title,'Projects');
  assert.ok(icon.parentElement.classList.contains('GAkraW_headerActions'));
  assert.equal(icon.previousElementSibling.id,'native-view');assert.equal(icon.nextElementSibling.id,'native-add');
  assert.equal(document.querySelectorAll('.dpm-workspace-add').length,0,'native add reused, no duplicate');
  assert.ok(document.querySelector('#native-search'));assert.ok(document.querySelector('#native-add'));
  assert.equal(document.querySelector('.dpm-dock').disabled,true,'no chat disables the current-project editor');
  await act(async()=>icon.click());
  assert.deepEqual(h.selections,[PAGE]);assert.ok(document.querySelector('.dpm-page .dpm-table'));
  assert.equal(document.querySelector('[role=dialog]'),null);
  assert.equal(h.rows().length,25);assert.equal(h.ids()[0],'p66');
  assert.equal(h.status(),'Page 1 / 3, 67 projects');
  assert.equal(h.button('Previous page').disabled,true);
  assert.equal(document.querySelector('select[aria-label="Per page"]').value,'25');
  assert.deepEqual([...document.querySelector('select[aria-label="Per page"]').options].map(o=>o.value),['10','25','50','100']);
  await h.click('Next page');assert.equal(h.rows().length,25);assert.equal(h.status(),'Page 2 / 3, 67 projects');
  await h.click('Next page');assert.equal(h.rows().length,17);assert.equal(h.button('Next page').disabled,true);
  await h.click('Previous page');assert.equal(h.status(),'Page 2 / 3, 67 projects');
  await h.search('pRoJeCt 05');assert.deepEqual(h.ids(),['p05']);assert.equal(h.status(),'Page 1 / 1, 1 projects');
  await h.search('D:/WORK/42');assert.deepEqual(h.ids(),['p42']);
  await h.search('e:/reference/group1');assert.equal(h.rows().length,22);assert.equal(h.status(),'Page 1 / 1, 22 projects');
  await h.search('nonexistent');assert.equal(h.rows().length,0);assert.match(document.querySelector('.dpm-page').textContent,/No matching projects/);assert.equal(h.status(),'Page 1 / 1, 0 projects');
  assert.equal(h.button('Next page').disabled,true);assert.equal(h.button('Previous page').disabled,true);
  await h.search('');await h.change('Per page',10);assert.equal(h.rows().length,10);assert.equal(h.status(),'Page 1 / 7, 67 projects');
  await h.click('Next page');await h.change('Per page',50);assert.equal(h.rows().length,50);assert.equal(h.status(),'Page 1 / 2, 67 projects');
  await h.change('Per page',100);assert.equal(h.rows().length,67);assert.equal(h.button('Next page').disabled,true);
  await h.change('Sort projects','recent');assert.deepEqual(h.ids().slice(0,4),['p66','p65','p64','p63']);
  assert.equal(h.dom.window.localStorage.getItem('dsh-workdock-sort'),'recent');
  assert.equal(h.button('+ Add project').disabled,true);assert.ok(!h.rows()[0].textContent.includes('Use in this chat'));
  assert.ok(h.requests.every(r=>r.args.action==='list'),'browsing must only list projects');
  assert.deepEqual(h.created,[]);assert.deepEqual(h.workspaceCalls,[]);assert.deepEqual(h.started,[]);
  await h.click('Back to chat');assert.equal(h.selections.at(-1),null);assert.equal(document.querySelector('.dpm-page'),null);
});

test('page-size persistence, stable id ties and reload clamp after list shrink',async t=>{
  const tied=fixtures().map(p=>({...p,title:'Same',lastUsedAt:100})).reverse();
  const h=await harness(t,{storage:{'dsh-workdock-page-size':'10'},projects:tied});
  await h.open();assert.equal(h.rows().length,10);assert.deepEqual(h.ids().slice(0,4),['p66','p00','p01','p02']);
  await h.change('Sort projects','recent');assert.deepEqual(h.ids().slice(0,4),['p66','p00','p01','p02']);
  for(let i=0;i<6;i++)await h.click('Next page');
  assert.equal(h.status(),'Page 7 / 7, 67 projects');
  h.setProjects(tied.filter(p=>['p00','p01','p02'].includes(p.id)));await h.click('Refresh');
  assert.equal(h.status(),'Page 1 / 1, 3 projects');assert.deepEqual(h.ids(),['p00','p01','p02']);
  await h.change('Per page',50);assert.equal(h.dom.window.localStorage.getItem('dsh-workdock-page-size'),'50');
  await h.click('Back to chat');await h.open();assert.equal(document.querySelector('select[aria-label="Per page"]').value,'50');
  assert.equal(h.status(),'Page 1 / 1, 3 projects');
});

test('page editor cancel/save/failure retain search and page; deletion clamps last page',async t=>{
  const h=await harness(t,{storage:{'dsh-workdock-page-size':'10'}});
  await h.open();await h.search('Project');await h.change('Sort projects','recent');await h.click('Next page');
  const before=h.ids(),target=before[0];
  const editButton=h.button('Edit project',h.rows()[0]);editButton.focus();
  await h.click('Edit project',h.rows()[0]);assert.ok(document.querySelector('[role=dialog]'));
  assert.ok(document.querySelector('.dpm-page-content').hasAttribute('inert'),'background list is inert while editing');
  assert.equal(document.activeElement.id,'dpm-name');
  await h.input(document.getElementById('dpm-name'),'Project revised');await h.click('Cancel');
  assert.equal(document.querySelector('[role=dialog]'),null);assert.deepEqual(h.ids(),before);
  assert.equal(document.querySelector('.dpm-page-content').hasAttribute('inert'),false);
  assert.equal(document.activeElement,editButton,'cancel restores focus to the row action');
  assert.equal(document.querySelector('input[aria-label="Search projects"]').value,'Project');assert.equal(h.status(),'Page 2 / 7, 67 projects');
  assert.ok(!h.requests.some(r=>r.args.action==='save'));
  await h.click('Edit project',h.rows()[0]);await h.input(document.getElementById('dpm-name'),'Project 09 revised');
  h.setFailure('save');await h.click('Save');
  assert.ok(document.querySelector('[role=dialog]'));assert.equal(document.getElementById('dpm-name').value,'Project 09 revised');
  assert.match(document.querySelector('[role=dialog] [role=alert]').textContent,/Injected failure/);
  assert.equal(h.selections.at(-1),PAGE);assert.deepEqual(h.created,[]);assert.deepEqual(h.workspaceCalls,[]);
  h.setFailure(null);await h.click('Save');assert.equal(document.querySelector('[role=dialog]'),null);
  assert.ok(document.querySelector('.dpm-page'));assert.equal(h.status(),'Page 2 / 7, 67 projects');
  assert.equal(document.querySelector('input[aria-label="Search projects"]').value,'Project');
  assert.ok(h.requests.some(r=>r.args.action==='save'&&r.args.id===target));
  assert.equal(document.querySelector('select[aria-label="Sort projects"]').value,'recent');
  await h.click('Edit project',h.rows()[0]);h.setFailure('save');await h.click('Save');
  assert.match(document.querySelector('[role=dialog] [role=alert]').textContent,/Injected failure/);
  await h.click('Cancel');h.setFailure(null);
  assert.equal(document.querySelector('.dpm-page [role=alert]'),null,'cancel clears the editor failure rather than leaking it into the list');
  assert.equal(h.status(),'Page 2 / 7, 67 projects');
  // Keep 11 matching projects, visit the final page and remove its only item.
  h.setProjects(fixtures().slice(0,11));await h.click('Refresh');assert.equal(h.status(),'Page 2 / 2, 11 projects');
  assert.equal(h.rows().length,1);await h.click('Edit project',h.rows()[0]);await h.click('Remove project');
  assert.equal(document.querySelector('[role=dialog]'),null);assert.equal(h.status(),'Page 1 / 1, 10 projects');assert.equal(h.rows().length,10);
});

test('workspace toolbar survives native rerenders and cleans up without changing native controls',async t=>{
  const h=await harness(t);
  const fixture=document.getElementById('toolbar-fixture');
  const original=document.querySelector('.dpm-workspace-manage');
  await act(async()=>original.remove());
  assert.equal(document.querySelector('.dpm-workspace-manage'),original,'removed icon is restored once');
  await act(async()=>fixture.innerHTML='<div data-slot-children="sidebar"><div data-sidebar-workspace-header class="next_sectionHeader"><span>工作区</span><div class="next_headerActions next_headerActionsHidden"><button id="native-add">+</button></div></div></div><div class="decoy_sectionHeader"><div class="decoy_headerActions"></div></div>');
  assert.equal(document.querySelectorAll('.dpm-workspace-manage').length,1);
  const icon=document.querySelector('.dpm-workspace-manage');assert.ok(icon.classList.contains('next_iconButton'));
  assert.ok(icon.parentElement.classList.contains('next_headerActionsHidden'),'search visibility remains host-owned');
  assert.equal(document.querySelector('.decoy_headerActions').children.length,0);
  icon.focus();assert.equal(document.activeElement,icon,'keyboard focusable native button');
  await act(async()=>icon.click());assert.deepEqual(h.selections,[PAGE]);
  await act(async()=>h.dispose());assert.equal(document.querySelectorAll('.dpm-workspace-manage').length,0);
  await act(async()=>fixture.append(document.createElement('span')));
  assert.equal(document.querySelectorAll('.dpm-workspace-manage').length,0,'observer disconnected');
  assert.ok(document.getElementById('native-add'),'native controls remain after uninstall');
});

test('toolbar keeps view, management, add order and supplies missing native add without duplicates',async t=>{
  const h=await harness(t);
  const host=document.querySelector('.GAkraW_headerActions');
  const native=document.getElementById('native-add');
  assert.ok(host.classList.contains('dpm-workspace-actions'),'toolbar gets scoped width compatibility class');
  await act(async()=>native.remove());
  const fallback=host.querySelector('.dpm-workspace-add');assert.ok(fallback);
  assert.equal(fallback.title,'Add project');assert.equal(fallback.getAttribute('aria-label'),'Add project');
  assert.equal(host.lastElementChild,fallback);assert.ok(fallback.previousElementSibling.classList.contains('dpm-workspace-manage'));
  assert.equal(fallback.previousElementSibling.previousElementSibling.id,'native-view');
  await act(async()=>fallback.querySelector('path').dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true})));
  assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Add project');
  assert.equal(document.getElementById('dpm-name').value,'');assert.equal(document.querySelector('.dpm-page'),null);assert.deepEqual(h.selections,[]);
  await h.click('Cancel');
  await act(async()=>{native.setAttribute('aria-label','添加工作区');host.append(native);});
  assert.equal(host.querySelector('.dpm-workspace-add'),null,'fallback removed when native add returns');
  assert.equal(host.lastElementChild,native);assert.ok(native.previousElementSibling.classList.contains('dpm-workspace-manage'));
  await act(async()=>native.click());assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Add project');
  await h.click('Cancel');
  await act(async()=>native.remove());assert.equal(host.querySelectorAll('.dpm-workspace-add').length,1);
  await act(async()=>h.dispose());assert.equal(host.querySelectorAll('.dpm-workspace-add,.dpm-workspace-manage').length,0);
  assert.ok(!host.classList.contains('dpm-workspace-actions'),'native width restored on unload');
});

test('composer project chip edits the active project without opening the management page',async t=>{
  const h=await harness(t,{activeProjectId:'p10'});
  const chip=document.querySelector('.dpm-dock');chip.focus();
  assert.equal(chip.textContent,'','project names do not consume status-bar width');
  assert.ok(chip.querySelector('svg[aria-hidden="true"]'));
  assert.equal(chip.getAttribute('aria-label'),'Edit project: Project 10');
  assert.equal(chip.getAttribute('aria-haspopup'),'dialog');
  assert.equal(chip.title,'Edit project: Project 10\nD:/work/10');
  assert.equal(h.dom.window.getComputedStyle(chip).width,'24px');
  assert.equal(h.dom.window.getComputedStyle(chip).height,'24px');
  await act(async()=>chip.click());
  assert.ok(!chip.parentElement.contains(document.querySelector('[role=dialog]')),'editor renders in shell overlay, outside composer layout');
  assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Edit project');
  assert.equal(document.getElementById('dpm-name').value,'Project 10');
  assert.deepEqual([...document.querySelectorAll('.dpm-source')].map(n=>n.getAttribute('aria-label')),fixtures()[10].folders);
  assert.equal(document.querySelector('.dpm-page'),null);assert.deepEqual(h.selections,[]);
  await h.click('Cancel');assert.equal(document.querySelector('[role=dialog]'),null);
  assert.equal(document.activeElement,chip,'closing global editor restores chip focus');
  await act(async()=>chip.click());await h.input(document.getElementById('dpm-name'),'Renamed active');await h.click('Save');
  assert.ok(h.requests.some(r=>r.args.action==='save'&&r.args.id==='p10'&&r.sessionId==='s'));
  assert.equal(document.querySelector('[role=dialog]'),null);assert.deepEqual(h.selections,[]);
});

test('composer chip without an associated project opens a blank add form, never the list',async t=>{
  const h=await harness(t);
  const chip=document.querySelector('.dpm-dock');
  assert.equal(chip.textContent,'');assert.ok(chip.querySelector('svg'));
  assert.equal(chip.title,'Add project');assert.equal(chip.getAttribute('aria-label'),'Add project');
  await act(async()=>chip.click());assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Add project');
  assert.equal(document.getElementById('dpm-name').value,'');assert.equal(document.querySelector('.dpm-page'),null);
  assert.deepEqual(h.selections,[]);await h.click('Cancel');
});

test('project icon resolves the current association again instead of opening add from stale cache',async t=>{
  const h=await harness(t);
  const chip=document.querySelector('.dpm-dock');assert.equal(chip.title,'Add project');
  h.setActiveProject('p10');
  await act(async()=>chip.click());
  assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Edit project');
  assert.equal(document.getElementById('dpm-name').value,'Project 10');
  await h.click('Cancel');
  h.setFailure('list');
  await act(async()=>chip.click());
  assert.equal(document.querySelector('[role=dialog]'),null,'lookup errors never open an add form');
  assert.ok(document.body.textContent.includes('Injected failure'),'failure is visible outside a closed editor');
  assert.equal(chip.disabled,false,'failed requests can retry');
  h.setFailure(null);await act(async()=>chip.click());
  assert.equal(document.querySelector('[role=dialog]').getAttribute('aria-label'),'Edit project');
});

test('pending project lookup is deduplicated and cannot open an editor after switching sessions',async t=>{
  const h=await harness(t,{activeProjectId:'p10'});
  let finish;h.setListGate(new Promise(resolve=>{finish=resolve;}));
  const chip=document.querySelector('.dpm-dock'),before=h.requests.length;
  await act(async()=>{chip.click();chip.click();});
  assert.equal(h.requests.length,before+1,'double clicks share one lookup');
  assert.equal(chip.disabled,true);
  h.setActiveProject('p11');await act(async()=>h.setSession('s2'));
  assert.equal(document.querySelector('.dpm-dock').disabled,false,'a new session is not locked by the old lookup');
  await act(async()=>finish());
  assert.equal(document.querySelector('[role=dialog]'),null,'late results for the old session are discarded');
  await act(async()=>document.querySelector('.dpm-dock').click());
  assert.equal(document.getElementById('dpm-name').value,'Project 11');
});

test('new session waits for creation, prevents double clicks and keeps page visible on failure',async t=>{
  const h=await harness(t);await h.open();
  let finish;h.setCreateGate(new Promise(resolve=>{finish=resolve;}));
  const row=h.rows()[0],primary=fixtures().find(p=>p.id===row.dataset.projectId).primary;
  await h.click('New session',row);
  assert.equal(h.created.length,1);assert.equal(h.workspaceCalls[0].path,primary);
  assert.ok(document.querySelector('.dpm-page'));assert.deepEqual(h.opened,[]);assert.equal(h.selections.at(-1),PAGE);
  assert.equal(h.button('New session',row).disabled,true);await h.click('New session',row);assert.equal(h.created.length,1);
  await act(async()=>finish());assert.deepEqual(h.opened,['new-1']);assert.equal(h.events.at(-1),'open:new-1');assert.equal(document.querySelector('.dpm-page'),null);
  await h.open();h.setCreateGate(null);h.setFailure('session');await h.click('New session',h.rows()[0]);
  assert.ok(document.querySelector('.dpm-page'));assert.match(document.querySelector('.dpm-error').textContent,/Session creation failed/);assert.equal(h.opened.length,1);
  h.setFailure(null);await h.click('New session',h.rows()[0]);assert.deepEqual(h.opened,['new-1','new-3']);assert.equal(h.created.length,3);assert.equal(h.events.at(-1),'open:new-3');
});

test('invalid stored size defaults safely; removed bind entry stays absent and new session returns to conversation',async t=>{
  const h=await harness(t,{storage:{'dsh-workdock-page-size':'0'}});
  await h.open();assert.equal(document.querySelector('select[aria-label="Per page"]').value,'25');
  assert.ok(![...document.querySelectorAll('button')].some(b=>b.textContent==='Use in this chat'));
  assert.ok(!h.requests.some(r=>r.args.action==='bind'));
  await h.click('New session',h.rows()[0]);assert.equal(h.selections.at(-1),null);
  assert.deepEqual(h.started,[]);assert.equal(h.workspaceCalls.length,1);assert.equal(h.created.length,1);assert.equal(h.created[0].workspaceId,'w');
  assert.deepEqual(h.opened,['new-1']);assert.equal(h.events.at(-1),'open:new-1');
  assert.ok(h.requests.some(r=>r.args.action==='touch'&&!r.sessionId));
});
