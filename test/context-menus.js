import assert from 'node:assert/strict';

// Exercise the host contract, not a second implementation of its menu UI.
export function contextMenus() {
  const providers=new Map(),notices=[],listeners=new Set();
  let target=null,items=[],unsubscribe=[],opener=null,point;
  function close(){
    for(const dispose of unsubscribe.splice(0))dispose();
    target=null;items=[];opener=null;
    for(const listener of listeners)listener();
  }
  return {
    providers,notices,active:{getSnapshot:()=>target,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}},
    get items(){return items;},get point(){return point;},opener:{getSnapshot:()=>opener},
    register(provider){
      assert.ok(!providers.has(provider.id));
      providers.set(provider.id,provider);
      return ()=>providers.delete(provider.id);
    },
    openWorkspace({workspaceId,path,title}){
      this.open({kind:'workspace',value:{workspaceId,path,displayTitle:title}},{x:0,y:0},{opener:'test-row'});
    },
    open(next,anchor,options){
      close();point=anchor;
      const ordered=[...providers.values()].filter(p=>p.target===next.kind).sort((a,b)=>a.order-b.order);
      const resolve=()=>{items=ordered.flatMap(p=>p.resolve(next.value));};
      for(const provider of ordered)for(const source of provider.observe?.(next.value)??[]){
        if(source.subscribe)unsubscribe.push(source.subscribe(resolve));
      }
      resolve();
      target=next;
      for(const listener of listeners)listener();
      opener=options?.opener??null;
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
