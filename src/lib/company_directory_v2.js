// B6: one master keyed by ID; legacy exact name resolution is display-only.
// Never infer or merge companies from similar names or RFC.
export const COMPANY_RELATIONS_V2=Object.freeze(['Grupo SATHIA','Licitante externo','Asociado comercial','Aliado','Proveedor']);
export function companyDirectoryV2(companies=[]){
 const counts=new Map();for(const c of companies)if(c?.id)counts.set(c.id,(counts.get(c.id)||0)+1);
 return companies.filter(c=>c?.id&&counts.get(c.id)===1&&c.archived!==true).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es-MX')||String(a.id).localeCompare(String(b.id)));
}
export function resolveCompanyV2(companies,id,name){
 const list=companyDirectoryV2(companies);
 if(id)return list.find(c=>c.id===id)||null;
 if(!name)return null;
 const exact=list.filter(c=>c.name===name);return exact.length===1?exact[0]:null;
}
export function resolveProjectCompaniesV2(project,companies){
 return {manager:resolveCompanyV2(companies,project.companyManagerIdV2,project.company),bidder:resolveCompanyV2(companies,project.companyBidderIdV2,project.empresaLicitante),allies:(project.companyAlliesIdsV2||[]).map(id=>resolveCompanyV2(companies,id)).filter(Boolean)};
}
export function resolveQuoteIssuerV2(project,cot,companies){
 if(cot?.emitterIdV2)return resolveCompanyV2(companies,cot.emitterIdV2);
 return resolveCompanyV2(companies,project?.companyManagerIdV2,project?.company);
}
const str=v=>String(v||'').trim();
export function companyPdfFieldsV2(company){
 if(!company)return {ok:false,missing:['Empresa emisora identificada'],data:null};
 const data={nombreComercial:str(company.nombreComercial)||str(company.name),razonSocial:str(company.razonSocial)||str(company.name),rfc:str(company.rfc),direccion:[company.address||company.domicilio,company.cp,company.ciudad,company.estado].map(str).filter(Boolean).join(', '),telefono:str(company.telefono),correo:str(company.correo),logo:str(company.logo),pie:str(company.pdfFooterV2),responsable:str(company.representanteLegal),cargo:str(company.cargoRepresentante)};
 const names={razonSocial:'Razón social',rfc:'RFC',direccion:'Domicilio fiscal',logo:'Logotipo',pie:'Pie de página'};
 const missing=Object.keys(names).filter(k=>!data[k]).map(k=>names[k]);
 if(!data.telefono&&!data.correo)missing.push('Datos de contacto');
 return {ok:!missing.length,missing,data};
}
export function assertPdfIssuerV2(project,cot,company){
 const id=cot?.emitterIdV2||project?.companyManagerIdV2;
 if(!company||(id?company.id!==id:!project?.company||company.name!==project.company))throw Error('Identifica la empresa emisora en el Directorio; no se usará otra empresa');
 const result=companyPdfFieldsV2(company);
 if(!result.ok)throw Error('Datos faltantes de '+company.name+': '+result.missing.join(', '));
 return result.data;
}

const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const eq=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
export function copyCompanyRolesV2(safe,incoming,original,user){
 const next={...safe};
 for(const k of ['companyManagerIdV2','companyBidderIdV2','companyAlliesIdsV2'])if(own(incoming,k))next[k]=incoming[k];
 if(next.cotizacion||original?.cotizacion){
  const cot={...next.cotizacion};
  if(user?.role==='admin'&&own(incoming?.cotizacion,'emitterIdV2'))cot.emitterIdV2=incoming.cotizacion.emitterIdV2;
  else if(own(original?.cotizacion,'emitterIdV2'))cot.emitterIdV2=original.cotizacion.emitterIdV2;
  else delete cot.emitterIdV2;
  next.cotizacion=cot;
 }
 return next;
}
export function companyRolesChangedV2(before,after){
 return ['companyManagerIdV2','companyBidderIdV2','companyAlliesIdsV2'].some(k=>!eq(before?.[k],after?.[k]))||!eq(before?.cotizacion?.emitterIdV2,after?.cotizacion?.emitterIdV2)||
 (after?.companyManagerIdV2&&!eq(before?.company,after?.company))||(after?.companyBidderIdV2&&!eq(before?.empresaLicitante,after?.empresaLicitante))||
 (after?.ordenesCompra||[]).some(o=>o.proveedorIdV2&&!eq((before?.ordenesCompra||[]).find(x=>x.id===o.id)?.proveedorIdV2,o.proveedorIdV2));
}
export function validateCompanyRolesV2(before,after,companies){
 for(const [idKey,nameKey] of [['companyManagerIdV2','company'],['companyBidderIdV2','empresaLicitante']]){
  const id=after[idKey];if(eq(before?.[idKey],id)&&eq(before?.[nameKey],after[nameKey]))continue;
  if(id){const c=resolveCompanyV2(companies,id);if(!c||c.name!==after[nameKey])return {ok:false,error:'Empresa no coincide con el Directorio: '+nameKey};}
  else if(own(after,idKey)&&after[nameKey])return {ok:false,error:'Selecciona la empresa por ID'};
 }
 if(!eq(before?.companyAlliesIdsV2,after.companyAlliesIdsV2)){
  const ids=after.companyAlliesIdsV2;
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!resolveCompanyV2(companies,id)))return {ok:false,error:'Aliados inválidos'};
 }
 const emitter=after.cotizacion?.emitterIdV2;
 if(!eq(before?.cotizacion?.emitterIdV2,emitter)&&emitter&&!resolveCompanyV2(companies,emitter))return {ok:false,error:'Emisora no identificada'};
 for(const o of after.ordenesCompra||[]){if(!o.proveedorIdV2||eq((before?.ordenesCompra||[]).find(x=>x.id===o.id)?.proveedorIdV2,o.proveedorIdV2))continue;const c=resolveCompanyV2(companies,o.proveedorIdV2);if(!c||c.name!==o.proveedor)return {ok:false,error:'Proveedor no coincide con el Directorio'};}
 return {ok:true};
}
export function sanitizeCompanyV2(original,safe,incoming,user){
 const next={...safe};
 if(user?.role!=='admin'){
  if(!original&&Array.isArray(incoming.relacionesV2)&&incoming.relacionesV2.length===1&&incoming.relacionesV2[0]==='Proveedor')next.relacionesV2=['Proveedor'];
  else if(own(original,'relacionesV2'))next.relacionesV2=original.relacionesV2;else delete next.relacionesV2;
  if(own(original,'pdfFooterV2'))next.pdfFooterV2=original.pdfFooterV2;else delete next.pdfFooterV2;
 }
 if(own(next,'relacionesV2')&&(!Array.isArray(next.relacionesV2)||next.relacionesV2.some(r=>!COMPANY_RELATIONS_V2.includes(r))))throw Error('Relaciones inválidas');
 if(Array.isArray(next.relacionesV2))next.relacionesV2=[...new Set(next.relacionesV2)];
 return next;
}
