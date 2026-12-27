import {h,useState,useEffect,useRef} from '../lib/core.js';
import {file64} from './api.js';
import {formatBusinessDate} from '../lib/business_dates.js';
export const date=d=>formatBusinessDate(d)||'Sin fecha';
export const currency=v=>Number.isFinite(v)?(v/100).toLocaleString('es-MX',{style:'currency',currency:'MXN'}):'—';
export const delta=v=>(v>0?'+':'')+currency(v);
export const btn=(text,click,primary=false,disabled=false)=>h('button',{type:'button',className:primary?'bp':'',onClick:click,disabled},text);
export const info=(text,bad=false)=>h('p',{className:bad?'ex-alert':'ex-hint'},text);
export const row=(key,...items)=>h('div',{className:'ex-row',key},...items);
export const lines=(title,sub)=>h('div',{className:'ex-lines'},h('strong',null,title),h('small',null,sub));
export const panel=(title,...items)=>h('section',{className:'ex-box'},h('h3',null,title),...items);
export const actions=(...items)=>h('div',{className:'ex-actions'},...items);
export const field=(key,label,value='',type='text',props={})=>({key,label,value,type,...props});
export const select=(key,label,options,value)=>field(key,label,value??options[0]?.[0],'select',{options});
export const num=(key,label,value,min=1,max=1000)=>field(key,label,value,'number',{min,max});
export const mx=(key,label,value,zero=false)=>field(key,label,value,'number',{min:zero?0:.01,max:999999999.99,step:.01});
export const pdf=field('pdf','PDF original · hasta 2 MB','','file',{accept:'application/pdf'});
export const reason=field('reason','Motivo o evidencia de seguimiento');
export const when=(key,label,value,min,max)=>field(key,label,value,'date',{min,max});
export function Editor({spec,save,close}){
 const dialog=useRef(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{dialog.current.showModal();},[]);
 const submit=async e=>{
  e.preventDefault();if(busy)return;
  setError('');setBusy(true);
  try{
   const data=new FormData(e.currentTarget),input={...spec.extra};
   let document;
   for(const f of spec.fields){
    if(f.type==='file')document=await file64(data.get('pdf'));
    else if(f.type==='multi')input[f.key]=data.getAll(f.key);
    else input[f.key]=data.get(f.key);
   }
   await save(spec,input,document);
  }catch(e){setError(e.message);setBusy(false);}
 };
 return h('dialog',{ref:dialog,'aria-label':spec.title,onCancel:e=>{e.preventDefault();if(!busy)close();}},
  h('form',{onSubmit:submit},h('h2',null,spec.title),info(spec.note),
   h('div',{className:'ex-fields'},spec.fields.map(f=>{
    const {key,label,value,type,options,...attrs}=f;
    const props={name:key,required:true,defaultValue:value,...attrs};
    if(type==='multi')return h('fieldset',{key},h('legend',null,label),options.map(([v,t])=>h('label',{key:v},h('input',{type:'checkbox',name:key,value:v}),t)));
    return h('label',{key,className:type==='file'?'ex-wide':''},label,
     type==='select'?h('select',props,options.map(([v,t])=>h('option',{key:v,value:v},t))):h('input',{...props,type,maxLength:key==='vins'?24000:140}));
   })),
   error&&h('p',{role:'alert',className:'ex-alert'},error),
   actions(btn('Cancelar',close,false,busy),h('button',{className:'bp',disabled:busy},busy?'Guardando…':spec.submit||'Guardar'))));
}
