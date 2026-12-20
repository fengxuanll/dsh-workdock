import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, mkdir, rm, writeFile, readFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { apply } from '../src/index.js';
import { archiveDeletionBackend, deleteSessions } from '../src/archive-delete.js';

test('archive deletion closes only the selected idle archived agent before taking the workspace queue',async()=>{
  const state={archivedSessionIds:['a'],pinnedSessionIds:[]};
  const live=new Set(['a','b']);
  const effects=[...live].map(id=>Object.assign(async()=>{live.delete(id);},{[Symbol.for('cordis.effect')]:{label:`agentLoop.lifecycle(${id})`}}));
  const ctx={agents:{get:id=>live.has(id)?{session:{header:{id}},status:'idle',phase:{kind:'idle'},inbox:{nextTurn:[],nextStep:[]}}:undefined},
    get:key=>key==='sessionController'?{agents:{ctx:{fiber:{_disposables:effects}}}}:undefined,
    workspaceRegistry:{requireState:()=>state,enqueueOperation:fn=>{assert.deepEqual([...live],['b']);return fn();},list:()=>[],setState:()=>{}},emit(){}};
  const result=await deleteSessions(ctx,{stat:async()=>undefined,findLog:async()=>undefined},['a','b'],async()=>{},{archivedOnly:true});
  assert.deepEqual(result,{deletedSessionIds:['a'],skippedSessionIds:['b'],failures:[]});
});

test('background route reads and saves projects without executing commands or appending chat events',async()=>{
  const root=await mkdtemp(join(tmpdir(),'dpm-background-'));
  const disposers=[];
  let route,state,cwd=root,persistence;
  const workspaces=[];
  const agent={runMaintenance:task=>task(new AbortController().signal),session:{header:{id:'chat',cwd:root},append(){assert.fail('background UI must not append command records');}},
    ctx:{get:()=>({get:()=>cwd,set:async(_agent,path)=>{cwd=path;}})}};
  try{
    const primary=join(root,'primary');await mkdir(primary);
    const workspaceRegistry={list:()=>workspaces,create:async(path,title)=>{const workspace={id:'native',path,title};workspaces.push(workspace);return workspace;}};
    const removed=[];
    let live={session:{header:{id:'restored'}},status:'running',phase:{kind:'idle'},inbox:{nextTurn:[],nextStep:[]}};
    const dispose=async()=>{assert.equal(held,false);assert.equal(queued,false);live=undefined;};
    dispose[Symbol.for('cordis.effect')]={label:'agentLoop.lifecycle(restored)'};
    const controller={agents:{ctx:{fiber:{_disposables:new Set([dispose])}}}};
    await apply({
      connection:{fetch:{register:value=>{route=value;return()=>{route=null;};}}},agents:{get:id=>id==='chat'?agent:id==='restored'?live:undefined},
      get:key=>key==='sessionPersistence'?persistence:key==='sessionController'?controller:undefined,emit:(name,id)=>removed.push([name,id]),
      storageDomain:{open:async spec=>{
        state=spec.global.schema.parse(spec.global.initial);
        return {global:{get:()=>state,set:async value=>{state=spec.global.schema.parse(value);}},close(){}};
      }},
      workspaceRegistry,
      commands:{register(){},execute(){assert.fail('background UI must not call commands.execute');}},tools:{register(){}},systemPrompt:{context(){}},on(){},effect:fn=>disposers.push(fn()),
    });
    assert.equal(route.path,'/api/dsh-workdock');assert.deepEqual(route.methods,['POST']);
    const post=async payload=>route.fetch(new Request('https://host/api/dsh-workdock',{method:'POST',body:JSON.stringify(payload)}));
    assert.equal((await post({args:{action:'list'}})).status,200);
    const deletion={action:'delete_archived_sessions',sessionIds:['archived','archived','restored','chat','locked','linked']};
    assert.equal((await post({args:deletion})).status,501);
    const log=id=>join(root,'sessions','_no-cwd',id,'session.v2.jsonl');
    const files=new Set(deletion.sessionIds);
    for (const id of files) {
      await mkdir(join(log(id),'..'),{recursive:true});
      await writeFile(log(id),id);
    }
    const sibling=join(log('archived'),'..','session.jsonl');
    const lock=join(log('archived'),'..','session.lock');
    await writeFile(sibling,'older generation');await writeFile(lock,'keep inode');
    await writeFile(join(log('archived'),'..','unrelated.txt'),'preserve');
    await symlink(join(log('restored'),'..'),join(log('linked'),'..','session.lock'),'junction');
    let archive={archivedSessionIds:['archived','restored','chat','locked','linked'],pinnedSessionIds:[]},held=false,queued=false,failCleanup=true;
    const account=new Set(['archived']);
    workspaces.push({id:'accounting',path:root,title:'Accounting',async detachSession(id){
      if (id==='archived' && failCleanup) throw Error('accounting temporarily unavailable');
      account.delete(id);
    }});
    Object.assign(workspaceRegistry,{
      async enqueueOperation(fn){
        archive={...archive,archivedSessionIds:archive.archivedSessionIds.filter(id=>id!=='restored')};
        queued=true;try{return await fn();}finally{queued=false;}
      },
      requireState:()=>archive,setState:async value=>{assert.ok(queued);archive=value;},
    });
    persistence={
      root:join(root,'sessions'),locate:({id})=>({kind:'jsonl',path:log(id)}),
      findLog:async id=>await access(log(id)).then(()=>({sourcePath:log(id)}),()=>undefined),
      async stat(id){
        assert.ok(queued);
        return await this.findLog(id) ? {header:{id},revision:'on-disk',location:this.locate({id})} : undefined;
      },
      async acquireLease(id){
        if(id==='locked')throw Error('already owned');
        assert.ok(['archived','restored'].includes(id));assert.equal(held,false);held=true;
        return {release:async()=>{
          await assert.rejects(access(log(id)),{code:'ENOENT'});
          if(id==='archived'){
            await assert.rejects(access(sibling),{code:'ENOENT'});
            assert.equal(await readFile(lock,'utf8'),'keep inode');
          }
          held=false;
        }};
      },
    };
    assert.equal((await (await post({args:{action:'list'}})).json()).value.canDeleteArchivedSessions,true);
    assert.equal((await post({args:{...deletion,sessionIds:[],scope:'all'}})).status,400);
    assert.equal((await post({sessionId:'chat',args:deletion})).status,400);
    const first=(await (await post({args:deletion})).json()).value;
    assert.deepEqual(first.deletedSessionIds,[]);
    assert.deepEqual(first.skippedSessionIds,['restored']);
    assert.deepEqual(first.failures.map(({sessionId})=>sessionId),['archived','chat','locked','linked']);
    assert.deepEqual([...account],['archived']);
    for(const id of ['restored','chat','locked','linked']) assert.equal(await readFile(log(id),'utf8'),id);
    assert.equal(await readFile(join(log('archived'),'..','unrelated.txt'),'utf8'),'preserve');
    failCleanup=false;
    const retry=(await (await post({args:{...deletion,sessionIds:['archived','archived']}})).json()).value;
    assert.deepEqual(retry,{deletedSessionIds:['archived'],skippedSessionIds:[],failures:[]});
    assert.deepEqual(archive.archivedSessionIds,['chat','locked','linked']);
    assert.equal(account.size,0);assert.deepEqual(removed,[['api-session/removed','archived']]);
    const deleteOne=sessionIds=>post({args:{action:'delete_session',sessionIds}});
    assert.equal((await deleteOne(['restored','chat'])).status,400);
    const openSession=(await (await deleteOne(['chat'])).json()).value;
    assert.match(openSession.failures[0].message,/会话暂时无法关闭/);
    assert.equal(await readFile(log('chat'),'utf8'),'chat');
    assert.match((await (await deleteOne(['restored'])).json()).value.failures[0].message,/执行任务/);
    live.status='idle';live.inbox.nextTurn.push('pending');
    assert.match((await (await deleteOne(['restored'])).json()).value.failures[0].message,/待处理的消息/);
    assert.equal(await readFile(log('restored'),'utf8'),'restored');
    live.inbox.nextTurn=[];
    assert.deepEqual((await (await deleteOne(['restored'])).json()).value,
      {deletedSessionIds:['restored'],skippedSessionIds:[],failures:[]});
    assert.deepEqual(removed.at(-1),['api-session/removed','restored']);
    assert.equal(await readFile(log('linked'),'utf8'),'linked');
    workspaces.length=0;
    const saved=await post({sessionId:'chat',args:{action:'save',title:'Quiet project',folders:[primary],primary}});
    assert.equal(saved.status,200);assert.equal(saved.headers.get('cache-control'),'no-store');
    assert.equal((await saved.json()).value.project.title,'Quiet project');
    assert.equal(cwd,primary);assert.equal(workspaces.length,1);
    const listed=await (await post({sessionId:'chat',args:{action:'list'}})).json();
    assert.equal(listed.value.projects.length,1);
    // 颜色操作不需要活动聊天，旧数据缺少 colors 字段也可直接升级。
    const projectId=listed.value.projects[0].id;
    for(const [target,id,color] of [['project',projectId,'purple'],['session','chat','blue'],['workspace','native','green']]) {
      assert.equal((await post({args:{action:'set_color',target,id,color}})).status,200);
    }
    assert.deepEqual(state.colors,{[`project:${projectId}`]:'purple','session:chat':'blue','workspace:native':'green'});
    const colors=(await (await post({args:{action:'list'}})).json()).value.colors;
    assert.deepEqual(colors,state.colors);
    for(const [target,id] of [['project',projectId],['session','chat'],['workspace','native']]) {
      assert.equal((await post({args:{action:'set_color',target,id,color:'#FF8800'}})).status,200);
      assert.equal(state.colors[`${target}:${id}`],'#ff8800');
    }
    assert.equal((await (await post({args:{action:'list'}})).json()).value.colors['session:chat'],'#ff8800');
    assert.equal((await post({args:{action:'set_color',target:'session',id:'chat',color:null}})).status,200);
    assert.equal(state.colors['session:chat'],undefined);
    for(const args of [
      {action:'set_color',target:'project',id:'missing',color:'red'},
      {action:'set_color',target:'session',id:'chat',color:'invalid'},
      {action:'set_color',target:'session',id:'chat'},
      {action:'set_color',target:'invalid',id:'chat',color:'red'},
    ])assert.equal((await post({args})).status,400);
    for(const color of ['#fff','#12345g','#12345678','#123456\n','rgb(1,2,3)','var(--color)',123456,{}]) {
      const before=structuredClone(state);
      assert.equal((await post({args:{action:'set_color',target:'session',id:'chat',color}})).status,400);
      assert.deepEqual(state,before);
    }
    assert.equal((await post({sessionId:'missing',args:{action:'bind',id:listed.value.projects[0].id}})).status,409);
    assert.equal((await post({args:{action:'unknown'}})).status,400);
    const oversized=await route.fetch(new Request('https://host/api/dsh-workdock',{method:'POST',body:'x'.repeat(131073)}));
    assert.equal(oversized.status,413);
    await (await post({sessionId:'chat',args:{action:'remove',id:listed.value.projects[0].id}})).json();
    assert.equal(state.projects.length,0);
  }finally{for(const dispose of disposers)await dispose?.();await rm(root,{recursive:true,force:true});}
});

const connectionModule=process.env.DSH_INSTALL_DIR && process.versions.electron
  ? pathToFileURL(join(process.env.DSH_INSTALL_DIR,'../dsh-client-connection/lib/index.js'))
  : new URL('../.reference/runtime/node_modules/@deepseek-ai/dsh-client-connection/lib/index.js',import.meta.url);
test('actual Harness Connection admits background routes only for the authenticated owner peer',{
  skip:!await access(connectionModule).then(()=>true,()=>false),
},async()=>{
  const {HostConnectionService}=await import(connectionModule);
  let called=0;
  const handler=HostConnectionService.prototype.createSharedFetchHandler.call({
    fetchRoutes:new Map([['/api/dsh-workdock',{methods:new Set(['POST']),requestBody:'buffered',fetch:async()=>{called++;return Response.json({ok:true});}}]]),interceptors:new Map(),
  },'/api');
  const request=new Request('https://host/api/dsh-workdock',{method:'POST'});
  assert.equal((await handler.fetch(request,{principal:{kind:'guest'}})).status,403);
  assert.equal(called,0);
  assert.equal((await handler.fetch(request,{principal:{kind:'owner'}})).status,200);
  assert.equal(called,1);
});

test('actual Harness JSONL persistence preserves a leased session and deletes it once closed',{
  skip:!process.env.DSH_INSTALL_DIR || !process.versions.electron,
},async()=>{
  const native=name=>import(pathToFileURL(join(process.env.DSH_INSTALL_DIR,'..',name,'lib','index.js')));
  const [{Context},{JsonlSessionPersistence},{SESSION_FORMAT_VERSION}]=await Promise.all([
    native('cordis'),native('dsh-session-persistence-jsonl'),native('dsh-session'),
  ]);
  const root=await mkdtemp(join(tmpdir(),'dpm-native-delete-'));
  try {
    const store=new JsonlSessionPersistence(new Context(),{root,compression:'none'});
    const writer=await store.create({id:'native-archive',version:SESSION_FORMAT_VERSION,createdAt:1,isSeeded:false,delegationDepth:0});
    const id=writer.header.id;
    let state={archivedSessionIds:[id],pinnedSessionIds:[]};
    const ctx={get:key=>key==='sessionPersistence'?store:undefined,agents:{get(){}},emit(){},workspaceRegistry:{
      enqueueOperation:fn=>fn(),requireState:()=>state,setState:async next=>{state=next;},list:()=>[],
    }};
    const backend=archiveDeletionBackend(ctx);
    assert.equal(backend,store);
    const remove=()=>deleteSessions(ctx,backend,[id],()=>{},{archivedOnly:true});
    try {
      await writer.flush();
      assert.equal((await remove()).failures[0].sessionId,id);
      assert.equal((await store.stat(id)).header.id,id);
    } finally { await writer.close(); }
    assert.deepEqual(await remove(),{deletedSessionIds:[id],skippedSessionIds:[],failures:[]});
    assert.equal(await store.stat(id),undefined);
    assert.deepEqual(state.archivedSessionIds,[]);
  } finally { await rm(root,{recursive:true,force:true}); }
});

test('background project management works without a chat and reports partial sync success',async()=>{
  const root=await mkdtemp(join(tmpdir(),'dpm-experience-'));
  const disposers=[];
  let route,state,cwd=root,failSync=true;
  const workspaces=[];
  const agent={runMaintenance:task=>task(new AbortController().signal),session:{header:{id:'chat',cwd:root}},ctx:{get:()=>({get:()=>cwd,set:async(_agent,path)=>{cwd=path;}})}};
  try {
    const primary=join(root,'primary'),reference=join(root,'reference');
    await mkdir(primary);await mkdir(reference);
    await apply({
      connection:{fetch:{register:value=>{route=value;return()=>{};}}},agents:{get:id=>id==='chat'?agent:undefined},
      storageDomain:{open:async spec=>{
        state=spec.global.schema.parse(spec.global.initial);
        return {global:{get:()=>state,set:async value=>{state=spec.global.schema.parse(value);}},close(){}};
      }},
      workspaceRegistry:{list:()=>workspaces,create:async(path,title)=>{
        if(failSync)throw Error('temporary sidebar failure');
        const workspace={id:'native',path,title};workspaces.push(workspace);return workspace;
      }},
      commands:{register(){}},tools:{register(){}},systemPrompt:{context(){}},on(){},effect:fn=>disposers.push(fn()),
    });
    const post=async(args,sessionId)=>{
      const response=await route.fetch(new Request('https://host/api/dsh-workdock',{method:'POST',body:JSON.stringify({args,sessionId})}));
      return {status:response.status,...await response.json()};
    };
    const saved=await post({action:'save',title:'Partial success',folders:[primary,reference],primary},'chat');
    assert.equal(saved.status,200);
    assert.match(saved.value.syncWarnings[0],/temporary sidebar failure/);
    const project=saved.value.project;
    assert.equal(state.projects[0].id,project.id);
    assert.ok(state.projects[0].lastUsedAt > 0);
    assert.equal(cwd,primary);
    failSync=false;
    const destinations=await post({action:'move_destinations'},'chat');
    assert.equal(destinations.status,200);
    assert.deepEqual(Object.keys(destinations.value).sort(),['activeProjectId','projects','sessionDirectory']);
    assert.equal(destinations.value.activeProjectId,project.id);
    assert.equal(destinations.value.sessionDirectory.projectPrimary,primary);
    assert.equal(workspaces.length,0,'opening the move menu does not sync native workspaces');
    assert.equal((await post({action:'move_destinations'})).status,409);
    const listed=await post({action:'list'});
    assert.equal(listed.status,200);
    assert.equal(listed.value.syncWarnings,undefined);
    assert.deepEqual(listed.value.directoryWarnings,[]);
    assert.equal(listed.value.activeProjectId,null);
    assert.equal(workspaces.length,1);
    await rm(reference,{recursive:true});
    const checked=await post({action:'check_directories',folders:[primary,reference,reference]});
    assert.equal(checked.status,200);
    assert.equal(checked.value.directoryWarnings.length,1);
    assert.equal(checked.value.directoryWarnings[0].path,reference);
    assert.ok(checked.value.directoryWarnings[0].error);
    const warning=(await post({action:'list'})).value.directoryWarnings[0];
    assert.equal(warning.projectId,project.id);
    assert.equal(warning.path,reference);
    for(const args of [{action:'pin',id:project.id},{action:'touch',id:project.id}]) {
      assert.equal((await post(args)).status,200);
    }
    assert.equal(state.projects[0].pinned,true);
    assert.equal((await post({action:'bind',id:project.id})).status,409);
    assert.equal((await post({action:'save',title:'No chat',folders:[primary],primary})).status,409);
    assert.equal((await post({action:'remove',id:project.id})).status,200);
    assert.equal(state.projects.length,0);
    assert.deepEqual(state.bindings,{});
    await access(primary);
  } finally {for(const dispose of disposers)await dispose?.();await rm(root,{recursive:true,force:true});}
});
