import test from 'node:test';
import assert from 'node:assert/strict';
import { economicsRankV2, validateUserMutationV2 } from './user_policy_v2.js';
const readOnly={id:'demo-a',role:'admin',active:true,economics_read:true,economics_write:false};
const none={...readOnly,economics_read:false};
const other={id:'demo-b',role:'admin',active:true};
test('B3 effective permission rank and self elevation',()=>{
 assert.equal(economicsRankV2(readOnly),1);
 assert.equal(economicsRankV2(none),0);
 for(const changes of [{economics_write:true},{economics_write:null}])
  assert.equal(validateUserMutationV2({actorId:'demo-a',target:readOnly,changes}).ok,false);
 assert.equal(validateUserMutationV2({actorId:'demo-a',target:none,changes:{economics_read:true}}).ok,false);
 assert.equal(validateUserMutationV2({actorId:'demo-b',target:readOnly,changes:{economics_write:true}}).ok,true);
});
test('B3 last admin and explicit economics grant on role promotion',()=>{
 assert.equal(validateUserMutationV2({actorId:'demo-a',target:readOnly,changes:{active:false},profiles:[readOnly]}).ok,false);
 assert.equal(validateUserMutationV2({actorId:'demo-a',target:readOnly,changes:{active:false},profiles:[readOnly,other]}).ok,true);
 const target={id:'demo-c',role:'empleado',active:true};
 assert.equal(validateUserMutationV2({actorId:'demo-b',target,changes:{role:'admin'}}).ok,false);
 assert.equal(validateUserMutationV2({actorId:'demo-b',target,changes:{role:'admin',economics_read:false,economics_write:false}}).ok,true);
});
