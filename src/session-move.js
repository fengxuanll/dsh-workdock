export const moveZh={moveProject:'移动到项目',moveHint:'移动后将清除会话专属目录',moveNative:'{name}（加入 Workdock）',moveDone:'会话已移动',moveUnsupported:'当前版本无法同步侧栏分组',moveBatch:'此分组包含跨项目移动，请逐个归档会话。',moveEmpty:'没有其他可用项目',moveLoading:'正在读取项目…',moveLoadFailed:'无法读取项目，请重新打开菜单',moveBusy:'正在移动会话…'};
export const moveEn={moveProject:'Move to project',moveHint:'Moving clears the session-specific directory',moveNative:'{name} (add to Workdock)',moveDone:'Session moved',moveUnsupported:'Sidebar grouping is unavailable in this version',moveBatch:'This group has moved sessions. Archive sessions individually.',moveEmpty:'No other projects available',moveLoading:'Loading projects…',moveLoadFailed:'Could not load projects. Reopen the menu to retry.',moveBusy:'Moving session…'};

function workspaceFor(items,p){
  return items.find(w=>w.path===p.primary)??items.find(w=>p.sessionRoots?.includes(w.path));
}

// DSH validates membership against immutable header.cwd. Project only the client
// snapshot, never the model's host rows, session header or archive/pin sets.
export function projectRows(items,targets){
  if(!targets.size)return items;
  const byId=new Map(items.map(w=>[w.workspaceId,w])),incoming=new Map();
  // A session can also start in Ungrouped, or outlive its original workspace.
  for(const [id,target] of targets){
    const row=byId.get(target);
    if(!row||row.sessionIds.includes(id))continue;
    if(!incoming.has(target))incoming.set(target,[]);
    incoming.get(target).push(id);
  }
  if(!incoming.size)return items;
  const rows=items.map(w=>{
    const ids=w.sessionIds.filter(id=>{
      const target=targets.get(id);
      if(!target||target===w.workspaceId||!byId.has(target))return true;
      return false;
    });
    return ids.length===w.sessionIds.length?w:{...w,sessionIds:ids};
  });
  return rows.map(w=>incoming.has(w.workspaceId)?{...w,sessionIds:[...incoming.get(w.workspaceId),...w.sessionIds]}:w);
}

export function installMoves(ctx,t,call,announce){
  const model=ctx.workspaces.list,pending=new Map(),loads=new Map();
  let moves=new Map(),available=false;
  ctx.effect(()=>{
    const build=model.buildSnapshot,batch=model.archiveAllSessions;
    if(typeof build!=='function'||typeof model.invalidate!=='function'||!Object.isExtensible(model))return;
    const affected=new Set();
    function snapshot(){
      const raw=build.call(this),targets=new Map();
      for(const [id,p] of moves)targets.set(id,workspaceFor(raw.items,p)?.workspaceId);
      const items=projectRows(raw.items,targets);
      affected.clear();
      items.forEach((row,i)=>{if(row!==raw.items[i])affected.add(row.workspaceId);});
      return items===raw.items?raw:{...raw,items};
    }
    // A native batch uses the original membership, not the displayed one.
    async function archive(id,...rest){
      this.getSnapshot();
      if(affected.has(id)){announce(t('moveBatch'),true);throw new Error(t('moveBatch'));}
      return batch.call(this,id,...rest);
    }
    model.buildSnapshot=snapshot;
    if(batch)model.archiveAllSessions=archive;
    available=true;
    return()=>{
      available=false;
      if(model.buildSnapshot===snapshot)model.buildSnapshot=build;
      if(model.archiveAllSessions===archive)model.archiveAllSessions=batch;
      if(moves.size)model.invalidate(true);
    };
  });
  function update(args,value,sessionId){
    if(!available)return;
    const prior=moves.size;
    if(args.action==='list'){
      const projects=new Map(value.projects.map(p=>[p.id,p]));moves=new Map();
      for(const id of Object.keys(value.movedSessions||{})){
        const p=projects.get(value.bindings?.[id]);if(p)moves.set(id,p);
      }
    }else if(value.deletedSessionIds){
      for(const id of value.deletedSessionIds)moves.delete(id);
    }else if(args.action==='remove'){
      for(const [id,p] of moves)if(p.id===args.id)moves.delete(id);
    }else if(['bind','save'].includes(args.action)&&value.project){
      for(const [id,p] of moves)if(p.id===value.project.id)moves.set(id,value.project);
      if(args.moveFrom!==undefined||moves.has(sessionId))moves.set(sessionId,value.project);
    }else return;
    if(prior||moves.size)model.invalidate(true);
  }
  async function withSession(id,run,signal){
    let ref;
    const release=()=>{ref?.release();ref=undefined;};
    signal?.throwIfAborted();
    try{
      ref=ctx.sessions.retain(id,{source:'mainView',facets:{conversation:true}});
      signal?.addEventListener('abort',release,{once:true});
      await ref.ready;
      signal?.throwIfAborted();
      return await run();
    }finally{
      signal?.removeEventListener('abort',release);
      release();
    }
  }
  function move(id,selected,result){
    if(pending.has(id))return pending.get(id);
    const job=Promise.resolve().then(async()=>{
      if(!available)throw Error(t('moveUnsupported'));
      const action=selected.id?{action:'bind',id:selected.id,revision:selected.revision}:{action:'save',title:selected.title,folders:[selected.primary],primary:selected.primary};
      // Selecting a leaf closes the menu; the write outlives menu preparation.
      const value=await withSession(id,()=>call(id,{...action,moveFrom:result.activeProjectId??null,directoryPolicy:'follow',directoryRevision:result.sessionDirectory.revision}));
      announce(t('moveDone')+' · '+value.project.title);
    }).catch(e=>announce(e.message||t('conflict'),true)).finally(()=>pending.delete(id));
    pending.set(id,job);
    return job;
  }
  // An async resolver would delay the entire native context menu. Keep its
  // contribution synchronous and load only while a menu observes this session.
  function observe({sessionId:id}){
    return [ctx.locale,{getSnapshot:()=>loads.get(id)?.value,subscribe(listener){
      if(!available)return ()=>{};
      let load=loads.get(id);
      if(!load){
        load={controller:new AbortController(),listeners:new Set(),value:null};
        loads.set(id,load);
        const {signal}=load.controller;
        const publish=value=>{
          if(signal.aborted)return;
          load.value=value;
          for(const notify of [...load.listeners])notify();
        };
        const read=()=>withSession(id,()=>call(id,{action:'move_destinations'},signal),signal);
        void (pending.has(id)?pending.get(id).then(read):read()).then(
          result=>publish({result}),
          ()=>publish({failed:true}),
        );
      }
      load.listeners.add(listener);
      return ()=>{
        load.listeners.delete(listener);
        if(!load.listeners.size&&loads.get(id)===load){loads.delete(id);load.controller.abort();}
      };
    }}];
  }
  function resolve({sessionId:id}){
    const submenu=children=>[{id:'move-to-project',label:t('moveProject'),children}];
    const status=key=>submenu([{id:key,label:t(key),disabled:true}]);
    if(!available)return status('moveUnsupported');
    if(pending.has(id))return status('moveBusy');
    const value=loads.get(id)?.value;
    if(value?.failed)return status('moveLoadFailed');
    const result=value?.result;
    if(!result)return status('moveLoading');
    if(!result.sessionDirectory)return status('needSession');
    const items=model.getSnapshot().items,used=new Set(),options=[];
    for(const p of result.projects){
      const w=workspaceFor(items,p);if(w)used.add(w.workspaceId);
      if(p.id!==result.activeProjectId)options.push(p);
    }
    for(const w of items)if(!used.has(w.workspaceId)&&!w.sessionIds.includes(id))options.push({title:w.title||w.path,primary:w.path});
    if(!options.length)return status('moveEmpty');
    const names=new Map();
    for(const p of options)names.set(p.title,(names.get(p.title)||0)+1);
    const children=options.map(p=>{
      const name=names.get(p.title)>1?`${p.title} — ${p.primary}`:p.title;
      return {id:p.id?`project:${p.id}`:`workspace:${p.primary}`,label:p.id?name:t('moveNative').replace('{name}',()=>name),run:()=>move(id,p,result)};
    });
    if(result.sessionDirectory.path)children.unshift({id:'directory-note',label:t('moveHint'),disabled:true});
    return submenu(children);
  }
  return {update,observe,resolve};
}
