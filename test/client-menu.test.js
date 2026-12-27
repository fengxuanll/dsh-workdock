import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {contextMenus} from './context-menus.js';

async function harness(){
 const dom=new JSDOM('<div data-row-key="workspace:w1">Workspace</div>',{url:'https://harness.test/proxy/',runScripts:'outside-only'});
 const previous={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.structuredClone=structuredClone;
 const entries=new Map(),effects=[],calls=[],opened=[],menus=contextMenus();
 let dictionary;
 const snapshot={byId:{s1:{id:'s1',retainedBy:{mainView:1}},s2:{id:'s2',retainedBy:{mainView:0}}}};
 const workspace={workspaceId:'w1',title:'One',path:'D:/one',sessionIds:['s1','s2']};
 const workspaces={items:[workspace]};
 const ctx={
   effect(fn){effects.push(fn());},
   locale:{register(_ns,values){dictionary=values.en;},bind:()=>key=>dictionary[key]},
   slots:{inject(_slot,fn){fn();},register(options,component){entries.set(options.id||options.key,{options,component});return()=>{};}},
   sessions:{list:{getSnapshot:()=>snapshot,subscribe:()=>()=>{}}},
   workspaces:{list:{getSnapshot:()=>workspaces,subscribe:()=>()=>{}}},
   uiWorkspace:{openSession:id=>opened.push(id)},remote:{},contextMenus:menus,
 };
 menus.register({id:'native.reveal',target:'workspace',order:200,resolve:({path})=>[{id:'reveal',label:'Reveal',run:()=>opened.push(path)}]});
 dom.window.fetch=async(url,options)=>{
   assert.equal(url.href,'https://harness.test/proxy/api/dsh-workdock');
   assert.equal(options.credentials,'same-origin');
   assert.equal(options.method,'POST');
   const request=JSON.parse(options.body);calls.push(request);
   const value=request.args.action==='delete_session'?{deletedSessionIds:request.args.sessionIds,failures:[]}:{colors:{}};
   return {ok:true,json:async()=>({ok:true,value})};
 };
 dom.window.__ModuleLoader__={load({factory}){factory(()=>React).apply(ctx);}};
 dom.window.eval(await readFile(new URL('../client.js',import.meta.url),'utf8'));
 return {dom,ctx,entries,calls,opened,menus:menus.providers,workspace,
   set confirm(value){dom.window.confirm=()=>value;},
   async flush(fn){await act(async()=>{await fn();});},
   async close(){
     menus.close();
     await act(async()=>{for(const dispose of effects.reverse())if(typeof dispose==='function')await dispose();});
     assert.deepEqual([...menus.providers.keys()],['native.reveal']);
     dom.window.close();
     for(const [key,value]of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
   }
 };
}

test('workspace and session directory controls remain host-owned',async()=>{
 const app=await harness();try{
   for(const id of ['dsh-workdock-dock','dsh-workdock-session-directory','dsh-workdock-session-directory-dialog','dsh-workdock-primary-tooltip'])assert.equal(app.entries.has(id),false,id);
   const menus=app.ctx.contextMenus;
   menus.openWorkspace(app.workspace);
   assert.deepEqual(menus.items.map(item=>item.label).sort(),['Pin','Reveal']);
   await menus.select('Reveal');
   assert.deepEqual(app.opened,['D:/one']);
   menus.open({kind:'session',value:{sessionId:'s2'}});
    assert.deepEqual(menus.items.map(item=>item.id),['move-to-project','delete-session']);
    assert.equal(menus.items[0].children[0].disabled,true);
   assert.ok(app.calls.every(call=>call.args.action==='list'));
 }finally{await app.close();}
});

test('move submenu excludes the source and targets the clicked session even if inactive',async()=>{
 const app=await harness();try{
   app.ctx.workspaces.list.getSnapshot().items.push({workspaceId:'w2',title:'Two',sessionIds:[]});
   const [menu]=app.menus.get('dsh-workdock.move-session').resolve({sessionId:'s2'});
   assert.equal(menu.label,'Move to project');assert.equal(menu.children.length,1);
   assert.equal(menu.children[0].label,'Two');
   await menu.children[0].run();
   assert.deepEqual(app.calls.at(-1),{sessionId:'s2',args:{action:'move_session',fromWorkspaceId:'w1',workspaceId:'w2'}});
 }finally{await app.close();}
});

test('session menu marks deletion red and submits only the confirmed session',async()=>{
 const app=await harness();try{
  const menu=app.menus.get('dsh-workdock.delete-session');
  assert.equal(menu.order,Number.MAX_SAFE_INTEGER);
  const [action]=menu.resolve({sessionId:'s2',displayTitle:'Captured session'});
  assert.equal(menu.target,'session');assert.equal(action.label,'Delete session');assert.equal(action.danger,true);
  const spacer=app.entries.get(action.icon.key).component();
  assert.equal(spacer.props.style.width,16);
  assert.equal(spacer.props['aria-hidden'],true);
  const prompts=[];
  app.dom.window.confirm=prompt=>{prompts.push(prompt);return prompts.length===2;};
  await app.flush(()=>action.run());
  assert.ok(app.calls.every(call=>call.args.action!=='delete_session'));
  await app.flush(()=>action.run());
  assert.match(prompts[1],/^Delete session “Captured session”\?.*cannot be undone/s);
  assert.deepEqual(app.calls.filter(call=>call.args.action==='delete_session'),[
   {args:{action:'delete_session',sessionIds:['s2']}},
  ]);
 }finally{await app.close();}
});

test('deleting the current chat starts a new session only on success without overriding later navigation',async()=>{
 const app=await harness();try{
  app.confirm=true;
  const menu=app.menus.get('dsh-workdock.delete-session');
  const remove=sessionId=>app.flush(()=>menu.resolve({sessionId})[0].run());
  app.ctx.uiWorkspace.startSession=()=>app.opened.push('new');
  await remove('s2');
  const fetch=app.dom.window.fetch;
  app.dom.window.fetch=async()=>({ok:true,json:async()=>({ok:true,value:{deletedSessionIds:[],failures:[{message:'busy'}]}})});
  await remove('s1');assert.deepEqual(app.opened,[]);
  app.dom.window.fetch=fetch;
  await remove('s1');assert.deepEqual(app.opened,['new']);
  app.dom.window.fetch=(...args)=>{
   const {s1,s2}=app.ctx.sessions.list.getSnapshot().byId;
   s1.retainedBy.mainView=0;s2.retainedBy.mainView=1;
   return fetch(...args);
  };
  await remove('s1');assert.deepEqual(app.opened,['new']);
 }finally{await app.close();}
});
