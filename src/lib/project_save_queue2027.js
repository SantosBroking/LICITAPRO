// LP-2027-DEV-003D — cola de autosave independiente por proyecto.
export function createProjectSaveQueue2027({delay=800,schedule=setTimeout,cancelSchedule=clearTimeout}={}){
  const states=new Map();
  const get=id=>{
    if(!states.has(id))states.set(id,{pending:null,runner:null,timer:null,running:false});
    return states.get(id);
  };
  const arm=(id,ms=delay)=>{
    const s=get(id);
    if(s.timer)cancelSchedule(s.timer);
    s.timer=schedule(()=>flush(id),ms);
  };
  const flush=async id=>{
    const s=get(id);s.timer=null;
    if(s.running||!s.pending)return;
    const payload=s.pending,runner=s.runner;
    s.pending=null;s.runner=null;s.running=true;
    let saved=null;
    try{saved=await runner(payload);}
    finally{
      s.running=false;
      if(s.pending){
        if(saved?.__serverUpdatedAt)s.pending={...s.pending,__serverUpdatedAt:saved.__serverUpdatedAt};
        arm(id,0);
      }else if(!s.timer)states.delete(id);
    }
  };
  return {
    enqueue(project,runner){
      if(!project?.id||typeof runner!=='function')return;
      const s=get(project.id);s.pending=project;s.runner=runner;
      if(!s.running)arm(project.id);
    },
    cancel(id){const s=states.get(id);if(!s)return;if(s.timer)cancelSchedule(s.timer);states.delete(id);},
    has(id){return states.has(id)},
    _flush:flush,
  };
}
