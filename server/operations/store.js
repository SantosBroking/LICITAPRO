import {createHash} from 'node:crypto';
import {businessDate} from '../../src/lib/business_dates.js';
import {check,Refusal,required} from './model.js';
import {execute,authorize} from './commands.js';
import {view} from './read.js';
import {projectSociety} from '../../src/lib/navigation2027.js';

const sha=b=>createHash('sha256').update(b).digest('hex');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
function pdf(value){
 check(typeof value==='string'&&value.length<2800000,'Se requiere un PDF de hasta 2 MB.');
 const bytes=Buffer.from(value,'base64');
 check(bytes.length<=2097152&&bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-1024).includes('%%EOF'),'PDF incompleto, inválido o demasiado grande.');
 return {bytes,sha:sha(bytes)};
}
function mayRead(data,id,a){
 if(a.finance_read)return true;
 return data.rules.some(r=>r.files.some(f=>f.id===id))||data.plans.some(p=>p.deliveries.some(d=>d.id===id));
}
export class Operations {
 constructor(pool,{workspace,profile,source,clock=()=>businessDate()}){
  this.pool=pool;this.workspace=workspace;this.profile=profile;this.source=source;this.clock=clock;
 }
 async run(subject,cmd){
  check(cmd&&typeof cmd==='object'&&typeof subject==='string'&&subject,'Sesión requerida.',401);
  const {action,id,plan=null,society}=cmd;
  check(['BROKING','SATHRI'].includes(society),'Elige una sociedad gestora.');
  check(plan===null||uuid(plan),'Plan no válido.');
  const scope=[this.workspace,society],client=await this.pool.connect();
  const query=(s,args=[])=>client.query(s,args).then(r=>r.rows);
  try{
   const write=!['read','download'].includes(action);
   await query('begin');
   await query("set local lock_timeout='4s'");
   const staff=await query('select subject,label,active,admin,finance_read,finance_write,approver,signer,society from lp_execution.members where workspace=$1 and society=$2 and active order by subject',scope);
   const actor=staff.find(m=>m.subject===subject);
   check(actor,'Sin acceso a la sociedad.',403);
   if(this.profile)await this.profile(client,actor);
   if(write)authorize(actor,action);
   const [row]=await query('select state,revision from lp_execution.books where workspace=$1 and society=$2'+(write?' for update':''),scope);
   check(row,'Espacio no habilitado.',403);
   const book=row.state,today=this.clock();
   if(action==='download'){
    check(uuid(id)&&mayRead(book,id,actor),'Documento restringido.',403);
    const [f]=await query('select bytes,sha from lp_execution.originals join lp_execution.changes using(workspace,id) where workspace=$1 and society=$2 and id=$3',[...scope,id]);
    check(f&&sha(f.bytes)===f.sha,'El archivo no está disponible o su integridad cambió.',409);
    await query('commit');return {pdf:f.bytes.toString('base64'),sha:f.sha};
   }
   let repeated=false;
   if(write){
    check(uuid(id)&&cmd.input&&typeof cmd.input==='object'&&!Array.isArray(cmd.input),'Falta el identificador o el contenido de la operación.');
    const digest=sha(JSON.stringify(cmd));
    const [existing]=await query('select digest,actor from lp_execution.changes where workspace=$1 and society=$2 and id=$3',[...scope,id]);
    if(existing){
     check(existing.digest===digest&&existing.actor===actor.subject,'Identificador ya utilizado.',409);
     repeated=true;
    }else{
     check(row.revision===cmd.revision,'Hay cambios de otro usuario. Actualiza antes de continuar.',409);
     const file=['award','order','submit','deliver','invoice'].includes(action)?pdf(cmd.pdf):null;
     let source;
     if(action==='create'&&cmd.input.source){
      const key=required(cmd.input.source);
      const p=await this.source?.(client,key,cmd.input,society);
      check(p&&p.id===key&&!p.archived&&projectSociety(p)===society,'El proyecto no está disponible en la sociedad seleccionada.',403);
      source={id:key,folio:p.folioProyecto||'',quote:p.cotizacion?.folio||'',name:p.name||key};
     }
     const {detail,identities}=execute(book,cmd,{actor,staff,id,today,file,source});
     row.revision++;
     const key=action==='create'?id:plan;
     await query('insert into lp_execution.changes(workspace,society,revision,id,actor,action,plan,digest,detail) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [...scope,row.revision,id,subject,action,key,digest,detail]);
     if(file)await query('insert into lp_execution.originals(workspace,id,sha,bytes) values($1,$2,$3,$4)',[this.workspace,id,file.sha,file.bytes]);
     if(identities.length)await query('insert into lp_execution.identities(workspace,kind,code,id) select $1,kind,code,$2 from unnest($3::text[],$4::text[]) as t(kind,code)',
      [this.workspace,id,identities.map(x=>x[0]),identities.map(x=>x[1])]);
     await query('update lp_execution.books set state=$3,revision=$4 where workspace=$1 and society=$2',[...scope,book,row.revision]);
    }
   }
   const history=actor.finance_read?await query('select revision,id,actor,action,at,plan,detail from lp_execution.changes where workspace=$1 and society=$2 and revision<=$3 order by revision desc limit 150',[...scope,row.revision]):[];
   const result=view(book,actor,staff,today,row.revision,history);
   await query('commit');return {...result,repeated};
  }catch(e){
   await client.query('rollback').catch(()=>{});
   if(e.code==='23505')throw new Refusal('El VIN, el proyecto o la referencia ya se registró. Revisa el historial.',409);
   if(e.code==='55P03'||e.code==='40P01')throw new Refusal('Hay otra operación en curso. Actualiza y vuelve a intentar.',409);
   throw e;
  }finally{client.release();}
 }
}
