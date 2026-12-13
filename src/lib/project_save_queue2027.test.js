import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectSaveQueue2027 } from './project_save_queue2027.js';
const tick=()=>new Promise(r=>setTimeout(r,0));
test('cola por proyecto conserva solo edición más reciente antes del flush',async()=>{
 const seen=[],q=createProjectSaveQueue2027({delay:0});
 q.enqueue({id:'p',v:1},async p=>{seen.push(p.v);return {...p,__serverUpdatedAt:'1'}});
 q.enqueue({id:'p',v:2},async p=>{seen.push(p.v);return {...p,__serverUpdatedAt:'2'}});
 await tick();await tick();assert.deepEqual(seen,[2]);
});
test('proyectos distintos no se bloquean',async()=>{
 let release;const gate=new Promise(r=>release=r),started=[];
 const q=createProjectSaveQueue2027({delay:0});
 q.enqueue({id:'a'},async p=>{started.push('a');await gate;return {...p,__serverUpdatedAt:'a2'}});
 q.enqueue({id:'b'},async p=>{started.push('b');return {...p,__serverUpdatedAt:'b2'}});
 await tick();assert.deepEqual(new Set(started),new Set(['a','b']));release();await tick();
});
test('edición durante save hereda updated_at del save anterior',async()=>{
 let release;const gate=new Promise(r=>release=r),seen=[];
 const q=createProjectSaveQueue2027({delay:0});
 q.enqueue({id:'p',__serverUpdatedAt:'old',v:1},async p=>{seen.push(p.__serverUpdatedAt);await gate;return {...p,__serverUpdatedAt:'new'}});
 await tick();
 q.enqueue({id:'p',__serverUpdatedAt:'old',v:2},async p=>{seen.push(p.__serverUpdatedAt);return {...p,__serverUpdatedAt:'new2'}});
 release();await tick();await tick();await tick();
 assert.deepEqual(seen,['old','new']);
});
