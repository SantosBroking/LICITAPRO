import {economicsUserV2,projectEconomicsResponseV2} from '../lib/economics_access_v2.js';
import {getPermissions} from '../lib/permissions.js';
// LP-2027-DEV-001 — cliente Supabase simulado para runtime demo.
import { createInitialDemoState, DEMO_STATE_VERSION } from './fixtures.js';
import { DEMO_PROFILES, DEMO_DEFAULT_PROFILE_ID } from './profiles.js';
import { isAuthorizationInbox2027 } from '../lib/authorization_workflow2027.js';
import { buildAuditEntries, visibleAuditEntries } from '../lib/audit_v2.js';

export const DEMO_STORAGE_KEY = 'lp_demo_v1';

let memoryState = null;
const authListeners = new Set();
const auditListeners = new Set();

function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
function deepFreeze(v){
  if(!v||typeof v!=='object'||Object.isFrozen(v)) return v;
  Object.freeze(v); Object.keys(v).forEach(k=>deepFreeze(v[k])); return v;
}
function freezeVersionRows(state){
  (state?.tables?.quote_versions||[]).forEach(deepFreeze);
  return state;
}
function storageAvailable(){ return typeof localStorage !== 'undefined'; }

function preserveValidationQuotes(fresh,stale){
  const freshQuotes=fresh?.tables?.quotes_standalone||[];
  const staleQuotes=stale?.tables?.quotes_standalone||[];
  const fixtureIds=new Set(freshQuotes.map(q=>q?.id).filter(Boolean));
  const preservedQuotes=staleQuotes.filter(q=>q?.id&&!fixtureIds.has(q.id)).map(clone);
  fresh.tables.quotes_standalone=[...freshQuotes,...preservedQuotes];

  const freshVersions=fresh?.tables?.quote_versions||[];
  const fixtureQuoteUids=new Set(freshVersions.map(v=>v?.quoteUid).filter(Boolean));
  const staleVersions=stale?.tables?.quote_versions||[];
  const preservedVersions=staleVersions
    .filter(v=>v?.quoteUid&&!fixtureQuoteUids.has(v.quoteUid))
    .filter((v,i,arr)=>arr.findIndex(x=>x.quoteUid===v.quoteUid&&Number(x.number)===Number(v.number))===i)
    .map(clone);
  fresh.tables.quote_versions=[...freshVersions,...preservedVersions];

  // Si una cotización independiente creada por Santiago ya estaba vinculada a
  // un proyecto fixture, restaura esa misma cotización en el proyecto.
  for(const q of preservedQuotes){
    if(!q?.linkedProjectId||!q?.cotizacion)continue;
    const row=(fresh.tables.projects||[]).find(r=>r?.id===q.linkedProjectId);
    if(row?.data) row.data={...row.data,cotizacion:clone(q.cotizacion)};
  }

  fresh.meta={
    ...(fresh.meta||{}),
    preservedValidationQuotes:preservedQuotes.length,
    preservedValidationVersions:preservedVersions.length,
  };
  return fresh;
}


export function normalizeDemoStateVersion(state){
  if(state?.version===DEMO_STATE_VERSION){
    // Evolución aditiva sin resetear cotizaciones ni historial del navegador.
    if(!state.meta?.b3ProfilesSeeded){
      const profiles=state.tables.user_profiles||[];
      for(const id of ['demo-mauricio-admin','demo-luis-eduardo']){
        if(!profiles.some(p=>p.id===id))profiles.push({...DEMO_PROFILES.find(p=>p.id===id)});
      }
      state.tables.user_profiles=profiles;
      state.meta={...state.meta,b3ProfilesSeeded:true};
    }
    return freezeVersionRows(state);
  }
  const fresh=preserveValidationQuotes(createInitialDemoState(),state);
  const profileId=state?.meta?.activeProfileId;
  if(DEMO_PROFILES.some(p=>p.id===profileId)) fresh.meta.activeProfileId=profileId;
  fresh.meta={...(fresh.meta||{}),migratedFromVersion:state?.version??null};
  return freezeVersionRows(fresh);
}

function persist(state) {
  const serialized=JSON.stringify(state);
  if (storageAvailable()) localStorage.setItem(DEMO_STORAGE_KEY, serialized);
  memoryState = JSON.parse(serialized);
  return state;
}

export function getDemoState() {
  if (storageAvailable()) {
    const raw=localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      try {
        const parsed=JSON.parse(raw);
        const normalized=normalizeDemoStateVersion(parsed);
        if(parsed?.version!==DEMO_STATE_VERSION) return freezeVersionRows(persist(normalized));
        return normalized;
      }
      catch(e) { localStorage.removeItem(DEMO_STORAGE_KEY); }
    }
  }
  if (memoryState) {
    const parsed=clone(memoryState);
    const normalized=normalizeDemoStateVersion(parsed);
    if(parsed?.version!==DEMO_STATE_VERSION) return freezeVersionRows(persist(normalized));
    return normalized;
  }
  return freezeVersionRows(persist(createInitialDemoState()));
}

function effectiveAuditActor(state){
  const id=state.meta?.activeProfileId||DEMO_DEFAULT_PROFILE_ID;
  return (state.tables?.user_profiles||[]).find(p=>p.id===id)||DEMO_PROFILES.find(p=>p.id===id);
}
export function readDemoAudit(){
  const state=getDemoState();
  return visibleAuditEntries(state.tables.audit_log||[],effectiveAuditActor(state));
}
export function subscribeDemoAudit(listener){
  auditListeners.add(listener);
  listener(readDemoAudit());
  return ()=>auditListeners.delete(listener);
}
function notifyAudit(){for(const listener of auditListeners){try{listener(readDemoAudit());}catch(e){console.error('[Audit] listener:',e);}}}
export function setDemoState(state,context={}){
  const previous=getDemoState();
  const events=buildAuditEntries(previous,state,effectiveAuditActor(previous),context);
  // El historial nunca se reemplaza con valores provenientes del formulario.
  state.tables.audit_log=[...(previous.tables.audit_log||[]),...events.map(data=>({id:data.id,user_id:'demo-workspace-lp2027',created_at:data.timestamp,data}))];
  const result=persist(state);
  if(events.length)notifyAudit();
  return result;
}

export function resetDemoData() {
  const result=persist(createInitialDemoState());notifyAudit();return result;
}

export function getActiveDemoProfile() {
  const state=getDemoState();
  const seed=DEMO_PROFILES.find(p=>p.id===state.meta?.activeProfileId)||DEMO_PROFILES.find(p=>p.id===DEMO_DEFAULT_PROFILE_ID);
  return {...seed,...(state.tables?.user_profiles||[]).find(p=>p.id===seed.id)};
}

function sessionFor(profile=getActiveDemoProfile()) {
  return {
    access_token:'demo-token-'+profile.id,
    token_type:'bearer',
    expires_in:3600,
    user:{ id:profile.id, email:profile.email },
  };
}

function emitAuth(event) {
  const session = event === 'SIGNED_OUT' ? null : sessionFor();
  for (const cb of [...authListeners]) queueMicrotask(()=>cb(event,session));
}

export function setDemoProfile(profileId) {
  const profile=DEMO_PROFILES.find(p=>p.id===profileId);
  if (!profile) throw new Error('[DEMO] Perfil no reconocido: '+profileId);
  const state=getDemoState();
  state.meta.activeProfileId=profile.id;
  persist(state);
  notifyAudit();
  emitAuth('SIGNED_IN');
  return profile;
}

function readColumn(row, column) {
  if (column.includes('->>')) {
    const [root,key]=column.split('->>');
    return row?.[root]?.[key];
  }
  return row?.[column];
}

function applyFilters(rows, filters) {
  return rows.filter(row => filters.every(f => {
    const actual=readColumn(row,f.column);
    if (f.operator==='eq') return actual===f.value;
    throw new Error('[DEMO] Operador Supabase no implementado: '+f.operator);
  }));
}

function projectFields(row, fields) {
  if (!fields || fields==='*') return clone(row);
  const keys=fields.split(',').map(s=>s.trim()).filter(Boolean);
  const out={};
  for (const key of keys) {
    const plain=key.split(':').pop().trim();
    if (plain in row) out[plain]=clone(row[plain]);
  }
  return out;
}

class DemoQuery {
  constructor(table) {
    this.table=table;
    this.operation='select';
    this.payload=null;
    this.filters=[];
    this.fields='*';
    this.orderSpec=null;
    this.limitValue=null;
    this.singleMode=false;
    this.countMode=null;
  }
  select(fields='*'){ this.operation='select'; this.fields=fields; return this; }
  eq(column,value){ this.filters.push({column,operator:'eq',value}); return this; }
  filter(column,operator,value){ this.filters.push({column,operator,value}); return this; }
  order(column,opts={}){ this.orderSpec={column,ascending:opts.ascending!==false}; return this; }
  limit(n){ this.limitValue=Number(n); return this; }
  maybeSingle(){ this.singleMode=true; return this; }
  update(payload){ this.operation='update'; this.payload=clone(payload); return this; }
  upsert(payload){ this.operation='upsert'; this.payload=clone(payload); return this; }
  insert(payload){ this.operation='insert'; this.payload=clone(payload); return this; }
  delete(opts={}){ this.operation='delete'; this.countMode=opts?.count||null; return this; }
  async execute(){
    const state=getDemoState();
    if(this.table==='audit_log'){
      const actor=effectiveAuditActor(state);
      if(this.operation!=='select'||actor?.role!=='admin'||actor.active===false)return {data:this.singleMode?null:[],error:{message:'bitácora reservada; solo el registrador automático escribe'},count:0};
      const visible=new Map(visibleAuditEntries(state.tables.audit_log||[],actor).map(x=>[x.id,x]));
      state.tables.audit_log=(state.tables.audit_log||[]).filter(r=>visible.has(r.id)).map(r=>({...r,data:visible.get(r.id)}));
    }
    const economicsActor=economicsUserV2(effectiveAuditActor(state));
    if(this.table==='projects'&&economicsActor.role==='admin'&&this.operation!=='select'&&!getPermissions(economicsActor).editarEconomia)return {data:[],error:{message:'Usa el endpoint operativo; escritura económica no autorizada'},count:0};
    if(this.table==='user_profiles'&&this.operation!=='select')return {data:[],error:{message:'Usa el endpoint de gestión de usuarios'},count:0};
    if (this.table==='quotes_standalone' && getActiveDemoProfile()?.role!=='admin') {
      return {data:this.singleMode?null:[],error:{message:'no autorizado'},count:0};
    }
    if (this.table==='quote_versions') {
      if (getActiveDemoProfile()?.role!=='admin') return {data:this.singleMode?null:[],error:{message:'no autorizado'},count:0};
      if (this.operation==='update'||this.operation==='delete') return {data:this.singleMode?null:[],error:{message:'inmutable'},count:0};
    }
    if (this.table==='inbox_items') {
      if (getActiveDemoProfile()?.role!=='admin') return {data:this.singleMode?null:[],error:{message:'no autorizado'},count:0};
      const current=state.tables.inbox_items||[];
      const protectedItem=x=>isAuthorizationInbox2027(x)||x?.type==='proyecto_nuevo';
      const matchedAuth=applyFilters(current,this.filters).some(protectedItem);
      const payloads=Array.isArray(this.payload)?this.payload:[this.payload].filter(Boolean);
      const payloadAuth=payloads.some(protectedItem);
      if((this.operation==='update'||this.operation==='delete')&&matchedAuth) return {data:this.singleMode?null:[],error:{message:'decisión DF-001 protegida'},count:0};
      if((this.operation==='insert'||this.operation==='upsert')&&payloadAuth) return {data:this.singleMode?null:[],error:{message:'decisión DF-001 protegida'},count:0};
    }
    if (!state.tables[this.table]) throw new Error('[DEMO] Tabla Supabase no implementada: '+this.table);
    const table=state.tables[this.table];
    let matched=applyFilters(table,this.filters);
    if (this.orderSpec) {
      const {column,ascending}=this.orderSpec;
      matched=[...matched].sort((a,b)=>{
        const av=readColumn(a,column), bv=readColumn(b,column);
        return av===bv?0:((av>bv?1:-1)*(ascending?1:-1));
      });
    }
    if (Number.isFinite(this.limitValue)) matched=matched.slice(0,this.limitValue);

    if(this.table==='projects'&&this.operation!=='select'){
      const oldHas=matched.some(r=>(r.data?.ordenesCompra||[]).length);
      const touchesStatus=(Array.isArray(this.payload)?this.payload:[this.payload]).some(r=>r?.data&&(Object.prototype.hasOwnProperty.call(r.data,'status')||Object.prototype.hasOwnProperty.call(r.data,'statusHistory')));
      if(touchesStatus&&['update','upsert','insert'].includes(this.operation))return {data:[],error:{message:'Los estados se modifican por el endpoint validado'},count:0};
      const newHas=(Array.isArray(this.payload)?this.payload:[this.payload]).some(r=>Array.isArray(r?.data?.ordenesCompra));
      if(oldHas||newHas)return {data:[],error:{message:'Las OC se guardan exclusivamente por el endpoint validado'},count:0};
    }
    if (this.operation==='select') {
      const data=matched.map(r=>projectFields(this.table==='projects'&&r.data?{...r,data:projectEconomicsResponseV2(r.data,economicsActor)}:r,this.fields));
      return {data:this.singleMode?(data[0]||null):data,error:null};
    }

    if (this.operation==='insert') {
      const values=Array.isArray(this.payload)?this.payload:[this.payload];
      const inserted=values.map(v=>({created_at:v.created_at||new Date().toISOString(),...clone(v)}));
      table.push(...inserted); setDemoState(state,{source:'demo-client'});
      return {data:clone(inserted),error:null,count:inserted.length};
    }

    if (this.operation==='update') {
      for (const row of matched) Object.assign(row,clone(this.payload));
      setDemoState(state,{source:'demo-client'});
      return {data:clone(matched),error:null,count:matched.length};
    }

    if (this.operation==='upsert') {
      const values=Array.isArray(this.payload)?this.payload:[this.payload];
      const changed=[];
      for (const value of values) {
        const keys=['id','project_id','user_id'];
        const key=keys.find(k=>value?.[k]!==undefined);
        let idx=key?table.findIndex(r=>r?.[key]===value[key]):-1;
        if (idx>=0) table[idx]={...table[idx],...clone(value)};
        else { table.push(clone(value)); idx=table.length-1; }
        changed.push(table[idx]);
      }
      setDemoState(state,{source:'demo-client'});
      return {data:clone(changed),error:null,count:changed.length};
    }

    if (this.operation==='delete') {
      const doomed=new Set(matched);
      const before=table.length;
      state.tables[this.table]=table.filter(r=>!doomed.has(r));
      const count=before-state.tables[this.table].length;
      setDemoState(state,{source:'demo-client'});
      return {data:null,error:null,...(this.countMode?{count}: {})};
    }

    throw new Error('[DEMO] Operación Supabase no implementada: '+this.operation);
  }
  then(onFulfilled,onRejected){ return this.execute().then(onFulfilled,onRejected); }
  catch(onRejected){ return this.execute().catch(onRejected); }
}

function queryProxy(table) {
  const target=new DemoQuery(table);
  return new Proxy(target,{
    get(obj,prop,receiver){
      if (typeof prop==='symbol') return Reflect.get(obj,prop,receiver);
      if (prop in obj) {
        const v=Reflect.get(obj,prop,receiver);
        return typeof v==='function'?v.bind(receiver):v;
      }
      throw new Error('[DEMO] Método Supabase no implementado: '+String(prop));
    }
  });
}

const auth={
  async getSession(){ return {data:{session:sessionFor()},error:null}; },
  async signInWithPassword({email}={}) {
    const profile=DEMO_PROFILES.find(p=>p.email===email) || getActiveDemoProfile();
    setDemoProfile(profile.id);
    return {data:{user:sessionFor(profile).user,session:sessionFor(profile)},error:null};
  },
  async signOut(){ emitAuth('SIGNED_OUT'); return {error:null}; },
  onAuthStateChange(callback){
    authListeners.add(callback);
    queueMicrotask(()=>callback('INITIAL_SESSION',sessionFor()));
    return {data:{subscription:{unsubscribe:()=>authListeners.delete(callback)}}};
  },
};

const storage={
  from(bucket){
    if (!bucket) throw new Error('[DEMO] Bucket requerido');
    return {
      async upload(path,fileOrBlob){
        const state=getDemoState(),id=bucket+'/'+path,rows=state.meta.auditStorageObjects||[];
        const row={id,bucket,path,size:fileOrBlob?.size??null,mime:fileOrBlob?.type||null,uploadedAt:new Date().toISOString()};
        state.meta.auditStorageObjects=[...rows.filter(x=>x.id!==id),row];
        setDemoState(state,{source:'storage-demo',reason:'Carga de archivo simulada'});
        return {data:{path},error:null};
      },
      async remove(paths){
        const state=getDemoState(),ids=new Set((paths||[]).map(p=>bucket+'/'+p));
        state.meta.auditStorageObjects=(state.meta.auditStorageObjects||[]).filter(x=>!ids.has(x.id));
        setDemoState(state,{source:'storage-demo',reason:'Retiro de referencia simulada'});
        return {data:(paths||[]).map(name=>({name})),error:null};
      },
      async createSignedUrl(path){ return {data:{signedUrl:'data:application/octet-stream;base64,'},error:null}; },
    };
  }
};

export function createDemoClient(){
  return { from:(table)=>queryProxy(table), auth, storage };
}

export { DEMO_PROFILES };
