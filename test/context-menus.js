import assert from 'node:assert/strict';

// Exercise the host contract, not a second implementation of its menu UI.
export function contextMenus() {
  const providers=new Map(),notices=[],listeners=new Set();
  let target=null,items=[],unsubscribe=[];
  function close(){
    for(const dispose of unsubscribe.splice(0))dispose();
    target=null;items=[];
    for(const listener of listeners)listener();
  }
  return {
    providers,notices,active:{getSnapshot:()=>target,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}},
    get items(){return items;},
    register(provider){
      assert.ok(!providers.has(provider.id));
      providers.set(provider.id,provider);
      return ()=>providers.delete(provider.id);
    },
    openWorkspace({workspaceId,path,title}){
      close();target={kind:'workspace',value:{workspaceId,path,displayTitle:title}};
      for(const listener of listeners)listener();
      const ordered=[...providers.values()].filter(p=>p.target===target.kind).sort((a,b)=>a.order-b.order);
      const resolve=()=>{items=ordered.flatMap(p=>p.resolve(target.value));};
      for(const provider of ordered)for(const source of provider.observe?.(target.value)??[]){
        if(source.subscribe)unsubscribe.push(source.subscribe(resolve));
      }
      resolve();
    },
    close,notify(message){notices.push(message);},
    select(label){
      const action=items.find(item=>item.label===label);
      assert.ok(action&&!action.disabled,`Unavailable menu action: ${label}`);
      close();
      return action.run();
    },
  };
}
