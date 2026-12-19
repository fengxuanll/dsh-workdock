export const moveZh={moveProject:'移动到项目',moveHint:'保留聊天记录，并改用目标项目的主要目录。会话专属目录将被清除，已启动的进程不受影响。',moveNative:'同时将此工作区添加到 Workdock。',moveDone:'会话已移动',moveUnsupported:'当前版本无法同步侧栏分组',moveBatch:'此分组包含跨项目移动，请逐个归档会话。',moveChoose:'选择目标项目',moveEmpty:'没有其他可用项目',moveLoading:'正在读取项目…'};
export const moveEn={moveProject:'Move to project',moveHint:'Keep the conversation and follow the target project directory. This clears the session override without changing running processes.',moveNative:'This workspace will also be added to Workdock.',moveDone:'Session moved',moveUnsupported:'Sidebar grouping is unavailable in this version',moveBatch:'This group has moved sessions. Archive sessions individually.',moveChoose:'Choose a destination',moveEmpty:'No other projects available',moveLoading:'Loading projects…'};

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

export function installMoves(ctx,React,t,call,announce){
  const h=React.createElement,model=ctx.workspaces.list;
  let moves=new Map(),available=false,request=null,version=0;
  const listeners=new Set(),subscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
  const publish=value=>{request=value;version++;for(const fn of listeners)fn();};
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
  function Dialog({target}){
    const [data,setData]=React.useState(null),[choice,choose]=React.useState(''),[error,fail]=React.useState(''),[busy,setBusy]=React.useState(false);
    const lock=React.useRef(false),dialog=React.useRef(null),id=target.sessionId;
    React.useEffect(()=>{
      let live=true,ref;
      dialog.current?.showModal?.();
      (async()=>{
        if(!available)throw Error(t('moveUnsupported'));
        if(!ctx.sessions.list.getSnapshot().byId[id]?.retainedBy?.mainView){
          ref=ctx.sessions.retain(id,{source:'mainView',facets:{conversation:true}});await ref.ready;
        }
        if(!live)return;
        const result=await call(id,{action:'list'});if(!live)return;
        if(!result.sessionDirectory)throw Error(t('needSession'));
        const items=model.getSnapshot().items,used=new Set(),options=[];
        for(const p of result.projects){
          const w=workspaceFor(items,p);if(w)used.add(w.workspaceId);
          if(p.id!==result.activeProjectId)options.push(p);
        }
        for(const w of items)if(!used.has(w.workspaceId)&&!w.sessionIds.includes(id))options.push({title:w.title||w.path,primary:w.path});
        setData({result,options});
      })().catch(e=>{if(live)fail(e.message);});
      return()=>{live=false;ref?.release();};
    },[target]);
    const selected=data?.options[choice],close=()=>{if(!lock.current)publish(null);};
    async function move(){
      if(!selected||lock.current)return;
      lock.current=true;setBusy(true);fail('');
      try{
        const {result}=data;
        const action=selected.id?{action:'bind',id:selected.id,revision:selected.revision}:{action:'save',title:selected.title,folders:[selected.primary],primary:selected.primary};
        const value=await call(id,{...action,moveFrom:result.activeProjectId??null,directoryPolicy:'follow',directoryRevision:result.sessionDirectory.revision});
        publish(null);announce(t('moveDone')+' · '+value.project.title);
      }catch(e){fail(e.message);lock.current=false;setBusy(false);}
    }
    return h('dialog',{ref:dialog,className:'dpm dpm-dialog',role:'dialog','aria-label':t('moveProject'),onCancel:e=>{e.preventDefault();close();},onKeyDown:e=>{if(e.key==='Escape'){e.preventDefault();close();}}},
      h('h2',null,t('moveProject')),h('p',null,target.displayTitle||id),
      data?h('select',{className:'dpm-directory-folders','aria-label':t('moveChoose'),disabled:busy,value:choice,onChange:e=>choose(e.target.value)},
        h('option',{value:''},t(data.options.length?'moveChoose':'moveEmpty')),
        ...data.options.map((p,i)=>h('option',{key:i,value:i},p.title+' — '+p.primary))):!error&&h('p',{role:'status'},t('moveLoading')),
      selected&&h('p',null,t('moveHint'),' ',!selected.id&&t('moveNative')),
      error&&h('div',{role:'alert',className:'dpm-error'},error),
      h('div',{className:'dpm-foot'},h('button',{disabled:busy,onClick:close},t('cancel')),h('button',{className:'dpm-save',disabled:busy||!selected,onClick:move},t('moveProject'))));
  }
  function Overlay(){React.useSyncExternalStore(subscribe,()=>version);return request?h(Dialog,{key:version,target:request}):null;}
  ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:'dsh-workdock-move',order:25},Overlay));
  return {update,open:target=>publish(target)};
}
