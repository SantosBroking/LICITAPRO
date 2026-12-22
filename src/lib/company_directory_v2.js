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
