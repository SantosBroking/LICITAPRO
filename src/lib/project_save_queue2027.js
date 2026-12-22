// LP-2027-DEV-003D — cola debounce independiente por proyecto.
export function createProjectSaveQueue2027({
  delay=800,
  setTimer=(fn,ms)=>setTimeout(fn,ms),
  clearTimer=t=>clearTimeout(t),
}={}){
  const states=new Map();

  const stateFor=id=>{
    let s=states.get(id);
    if(!s){s={timer:null,running:false,pending:null};states.set(id,s);}
    return s;
  };

  const cleanup=id=>{
    const s=states.get(id);
    if(s&&!s.running&&!s.pending&&!s.timer)states.delete(id);
  };

  const run=async id=>{
    const s=states.get(id);
    if(!s||s.running||!s.pending)return;
    const job=s.pending;s.pending=null;s.timer=null;s.running=true;
    try{
      const saved=await job.save(job.project);
      await job.onSaved?.(saved,job.project);
      // Una edición posterior pudo haberse encolado mientras la anterior
      // estaba en red. Hereda la revisión autoritativa recién guardada.
      if(s.pending&&saved?.__serverUpdatedAt){
        s.pending.project={...s.pending.project,__serverUpdatedAt:saved.__serverUpdatedAt};
      }
    }catch(error){
      if(error?.status===409||error?.code==='PROJECT_VERSION_CONFLICT') await job.onConflict?.(error,job.project);
      else await job.onError?.(error,job.project);
    }finally{
      s.running=false;
      if(s.pending&&!s.timer)s.timer=setTimer(()=>run(id),0);
      cleanup(id);
    }
  };

  return {
    enqueue(project,handlers){
      if(!project?.id)throw new Error('project.id requerido');
      const s=stateFor(project.id);
      s.pending={project:{...project},...handlers};
      if(s.timer)clearTimer(s.timer);
      if(!s.running)s.timer=setTimer(()=>run(project.id),delay);
    },
    cancel(id){
      const s=states.get(id);
      if(!s)return;
      if(s.timer)clearTimer(s.timer);
      s.timer=null;s.pending=null;
      cleanup(id);
    },
    isBusy(id){
      const s=states.get(id);
      return !!(s&&(s.running||s.pending||s.timer));
    },
    _runNow(id){
      const s=states.get(id);
      if(s?.timer){clearTimer(s.timer);s.timer=null;}
      return run(id);
    },
    _size(){return states.size;}
  };
}
