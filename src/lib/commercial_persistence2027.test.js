import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { quoteStore2027 } from './quote_store2027.js';
import { quoteVersions2027 } from './quote_versions2027.js';
import { createQuoteStoreSupabase2027 } from './quote_store_supabase2027.js';
import { createQuoteVersionsSupabase2027 } from './quote_versions_supabase2027.js';
import { createAuthorizationSupabase2027 } from './authorization_supabase2027.js';
import { repositoryContractOk2027 } from './contracts2027.js';
import { newCotizacion } from './calc.js';

const require=createRequire(import.meta.url);
const server=require('../../api/_lib/commercial2027.js');
const admin={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',role:'admin',active:true,email:'admin@test.local'};
const employee={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',role:'empleado',active:true,email:'employee@test.local'};

function fakeClient(){
  const calls=[];
  const rows={
    quote:[{id:'q-row',sociedad:'BROKING',client_name:'Cliente',client_notes:'',draft:newCotizacion('COT-X'),created_by:admin.id,created_at:'2027-01-01',updated_at:'2027-01-01',linked_project_id:null,history:[]}],
    quote_version:[{quote_uid:'11111111-1111-4111-8111-111111111111',version_number:1,snapshot:{cot:newCotizacion('C'),calc:{}},integrity:'h',engine_ref:'calc',frozen_by:admin.id,frozen_at:'2027-01-01',based_on:null,pdf_html_ref:null,pdf_html_sha256:null}],
    lp_authorizers:[{email:admin.email,facultad:'aprobacion_oferta',active:true}],
  };
  class B{
    constructor(table){this.table=table;this.filters=[];this.payload=null;this.op='select';}
    select(v){calls.push(['select',this.table,v]);return this}
    eq(k,v){this.filters.push(['eq',k,v]);calls.push(['eq',this.table,k,v]);return this}
    is(k,v){this.filters.push(['is',k,v]);calls.push(['is',this.table,k,v]);return this}
    insert(v){this.op='insert';this.payload=v;calls.push(['insert',this.table,v]);return this}
    update(v){this.op='update';this.payload=v;calls.push(['update',this.table,v]);return this}
    order(k,o){calls.push(['order',this.table,k,o]);return Promise.resolve({data:rows[this.table]||[],error:null})}
    limit(n){calls.push(['limit',this.table,n]);return Promise.resolve({data:rows[this.table]||[],error:null})}
    maybeSingle(){calls.push(['maybeSingle',this.table]);return Promise.resolve({data:(rows[this.table]||[])[0]||null,error:null})}
    single(){calls.push(['single',this.table]);return Promise.resolve({data:(rows[this.table]||[])[0]||null,error:null})}
    then(resolve,reject){return Promise.resolve({data:rows[this.table]||[],error:null}).then(resolve,reject)}
  }
  return {
    calls,
    from(table){calls.push(['from',table]);return new B(table)},
    async rpc(name,args){calls.push(['rpc',name,args]);return {data:[{version_id:'v',number:1}],error:null}},
  };
}

test('contratos demo/productivo tienen las mismas superficies públicas',()=>{
 const fc=fakeClient();
 assert.equal(repositoryContractOk2027(quoteStore2027,'quoteStore'),true);
 assert.equal(repositoryContractOk2027(createQuoteStoreSupabase2027({client:fc}),'quoteStore'),true);
 assert.equal(repositoryContractOk2027(quoteVersions2027,'quoteVersions'),true);
 assert.equal(repositoryContractOk2027(createQuoteVersionsSupabase2027({client:fc}),'quoteVersions'),true);
 assert.equal(repositoryContractOk2027({action(){}},'authorization'),true);
 assert.equal(repositoryContractOk2027(createAuthorizationSupabase2027({request:async()=>({ok:true})}),'authorization'),true);
});

test('bandera productiva apagada produce no disponible y cero llamadas',async()=>{
 const fc=fakeClient();
 const qs=createQuoteStoreSupabase2027({client:fc});
 const vs=createQuoteVersionsSupabase2027({client:fc});
 const au=createAuthorizationSupabase2027({request:async()=>{throw new Error('network')}}); 
 assert.equal((await qs.list(admin)).ok,false);
 assert.equal((await vs.list(admin,'u')).ok,false);
 assert.equal((await au.action(admin,'request_offer',{})).ok,false);
 assert.deepEqual(fc.calls,[]);
});

test('quote store activo usa quote/origin/kind/sociedad y persiste quote_uid desde borrador',async()=>{
 const fc=fakeClient(),qs=createQuoteStoreSupabase2027({client:fc,enabled:true});
 await qs.list(admin,'BROKING');
 assert.ok(fc.calls.some(c=>c[0]==='from'&&c[1]==='quote'));
 assert.ok(fc.calls.some(c=>c[0]==='eq'&&c[2]==='origin'&&c[3]==='lp2027'));
 assert.ok(fc.calls.some(c=>c[0]==='eq'&&c[2]==='lp_kind'&&c[3]==='standalone'));
 assert.ok(fc.calls.some(c=>c[0]==='eq'&&c[2]==='sociedad'&&c[3]==='BROKING'));
 const cot=newCotizacion('C');cot.quoteUid='11111111-1111-4111-8111-111111111111';
 await qs.update(admin,'q-row',{cotizacion:cot});
 const upd=fc.calls.find(c=>c[0]==='update'&&c[1]==='quote');
 assert.equal(upd[2].quote_uid,cot.quoteUid);
});

test('version store activo filtra por quote_uid',async()=>{
 const fc=fakeClient(),vs=createQuoteVersionsSupabase2027({client:fc,enabled:true});
 const uid='11111111-1111-4111-8111-111111111111';
 await vs.list(admin,uid);
 assert.ok(fc.calls.some(c=>c[0]==='from'&&c[1]==='quote_version'));
 assert.ok(fc.calls.some(c=>c[0]==='eq'&&c[2]==='quote_uid'&&c[3]===uid));
});

test('servidor puro valida admin/payload, RPC y DF-001 por identidad+facultad+integridad',async()=>{
 assert.equal(server.requireAdmin(employee).ok,false);
 assert.equal(server.validateQuotePayload({sociedad:'OTRA'}).ok,false);
 assert.equal(server.validateFreezePayload({quoteUid:'u',snapshot:{pdfClienteHtml:'x'},engineRef:'e',frozenAt:'2027-01-01T00:00:00Z'}).ok,false);
 const fc=fakeClient();
 const freeze=await server.freezeQuoteVersion({profile:admin,enabled:true,db:fc,payload:{
   quoteUid:'11111111-1111-4111-8111-111111111111',snapshot:{cot:{},calc:{}},engineRef:'e',frozenAt:'2027-01-01T00:00:00Z'
 }});
 assert.equal(freeze.ok,true);
 assert.ok(fc.calls.some(c=>c[0]==='rpc'&&c[1]==='lp_freeze_quote_version'));

 const item={type:'aprobar_oferta',status:'pendiente',assigned_to:admin.email,data:{quoteUid:'11111111-1111-4111-8111-111111111111',versionNumber:1,versionIntegrity:'h'}};
 const ok=await server.validateDf001Decision({profile:admin,item,db:fc});
 assert.equal(ok.ok,true);
 const wrong=await server.validateDf001Decision({profile:{...admin,email:'other@test.local'},item,db:fc});
 assert.equal(wrong.ok,false);
});


test('freeze productivo no preasigna integridad ni número: ambos quedan a cargo del RPC atómico',async()=>{
 const fc=fakeClient(),vs=createQuoteVersionsSupabase2027({client:fc,enabled:true});
 const cot=newCotizacion('COT-Z');cot.quoteUid='11111111-1111-4111-8111-111111111111';
 await vs.freeze(admin,{quoteId:'q-row',cot,config:{},companyObj:null,frozenAt:'2027-01-01T00:00:00Z'});
 const rpc=fc.calls.find(c=>c[0]==='rpc'&&c[1]==='lp_freeze_quote_version');
 assert.ok(rpc);assert.equal(rpc[2].p_integrity,null);
 assert.equal(rpc[2].p_frozen_at,'2027-01-01T00:00:00Z');
});
