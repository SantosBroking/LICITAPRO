import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectSaveQueue2027 } from './project_save_queue2027.js';

const tick=()=>new Promise(r=>setTimeout(r,0));

test('misma cola de proyecto serializa y propaga updated_at a la edición siguiente',async()=>{
  const timers=[];
  const q=createProjectSaveQueue2027({delay:1,setTimer:fn=>{timers.push(fn);return fn;},clearTimer:()=>{}});
  let release;
  const first=new Promise(r=>{release=r;});
  const calls=[];
  const save=async p=>{
    calls.push({...p});
    if(calls.length===1)return first;
    return {...p,__serverUpdatedAt:'rev3'};
  };
  q.enqueue({id:'p1',name:'A',__serverUpdatedAt:'rev1'},{save});
  timers.shift()(); // primera entra a red
  await tick();
  q.enqueue({id:'p1',name:'B',__serverUpdatedAt:'rev1'},{save});
  release({id:'p1',name:'A',__serverUpdatedAt:'rev2'});
  await tick();
  const next=timers.shift(); assert.equal(typeof next,'function'); next();
  await tick();
  assert.equal(calls.length,2);
  assert.equal(calls[1].name,'B');
  assert.equal(calls[1].__serverUpdatedAt,'rev2');
});

test('proyectos distintos no se bloquean entre sí',async()=>{
  const timers=[];
  const q=createProjectSaveQueue2027({delay:1,setTimer:fn=>{timers.push(fn);return fn;},clearTimer:()=>{}});
  const started=[];
  let r1,r2;
  q.enqueue({id:'p1'},{save:p=>new Promise(r=>{started.push(p.id);r1=r;})});
  q.enqueue({id:'p2'},{save:p=>new Promise(r=>{started.push(p.id);r2=r;})});
  timers.splice(0).forEach(fn=>fn());
  await tick();
  assert.deepEqual(new Set(started),new Set(['p1','p2']));
  r1({id:'p1',__serverUpdatedAt:'r2'});r2({id:'p2',__serverUpdatedAt:'r2'});
  await tick();
});

test('conflicto 409 es visible por callback y no se reporta como error genérico',async()=>{
  const timers=[];let conflicts=0,errors=0;
  const q=createProjectSaveQueue2027({delay:1,setTimer:fn=>{timers.push(fn);return fn;},clearTimer:()=>{}});
  const err=Object.assign(new Error('conflicto'),{status:409,code:'PROJECT_VERSION_CONFLICT'});
  q.enqueue({id:'p1'},{save:async()=>{throw err;},onConflict:()=>{conflicts++;},onError:()=>{errors++;}});
  timers.shift()();await tick();
  assert.equal(conflicts,1);assert.equal(errors,0);
});
