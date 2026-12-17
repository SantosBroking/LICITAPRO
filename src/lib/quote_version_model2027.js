// LP-2027-DEV-003B — modelo puro de versiones congeladas.
import { calcCotizacion } from './calc.js';
import { buildCommercialBreakdown, commercialBasisHash, getMissingCommercialCosts, validateCommercialBreakdown } from './commercial_breakdown.js';
import { CATALOG_PRODUCTS, KIT_MAP } from './catalog.js';
import { canonicalJson2027,sha256Hex2027,deepClone2027,deepFreeze2027 } from './integrity2027.js';

export const ENGINE_REF_2027='calc.js@edc4e64a6ff2';
export const VERSION_INTEGRITY_ALERT='La versión congelada difiere del motor actual o fue alterada';
export const QUOTE_VERSION_METADATA_FIELDS=Object.freeze(['quoteUid','basedOn']);

export function preserveQuoteVersionMetadata2027(currentCot,updatedCot){
  const next=deepClone2027(updatedCot||{});
  for(const field of QUOTE_VERSION_METADATA_FIELDS){
    if(currentCot?.[field]!==undefined&&currentCot?.[field]!==null) next[field]=currentCot[field];
  }
  return next;
}

export function buildFreezePreview2027(cot){
  const calc=calcCotizacion(cot||{});
  const missingCosts=getMissingCommercialCosts(cot||{});
  const commercialValidation=cot?.desgloseComercial?.enabled===true
    ? validateCommercialBreakdown(cot,calc.ventaTotal)
    : null;
  return {calc,missingCosts,commercialValidation};
}

function usedCatalogIds(cot,config){
  const ids=new Set();
  (cot?.partidas||[]).forEach(p=>{if(p?.vehiculoId)ids.add(p.vehiculoId);});
  (cot?.equipo||[]).forEach(e=>{if(e?.productoId)ids.add(e.productoId);});
  const custom=config?.customProducts||[];
  const map={...KIT_MAP};
  custom.forEach(p=>{
    if(p?.kitItems?.length) map[p.id]=p.kitItems;
    else if(p?._esKit===false) delete map[p.id];
  });
  let changed=true;
  while(changed){
    changed=false;
    [...ids].forEach(id=>(map[id]||[]).forEach(child=>{if(!ids.has(child)){ids.add(child);changed=true;}}));
  }
  return {ids,map};
}

export function buildPdfContext2027({cot,config,companyObj}){
  const {ids,map}=usedCatalogIds(cot,config||{});
  const combined=[...CATALOG_PRODUCTS,...(config?.customProducts||[])];
  const catalogEntries=combined.filter(p=>ids.has(p.id)).map(deepClone2027);
  const customProducts=(config?.customProducts||[]).filter(p=>ids.has(p.id)).map(deepClone2027);
  const kits={};
  Object.entries(map).forEach(([id,items])=>{if(ids.has(id))kits[id]=deepClone2027(items);});
  return {
    companyObj:deepClone2027(companyObj||null),
    config:{empresa:deepClone2027(config?.empresa||{}),customProducts,kits},
    catalogEntries,
  };
}

export function integrityPayload2027(version){
  return {
    quoteUid:version.quoteUid,
    number:version.number,
    frozenAt:version.frozenAt,
    frozenBy:version.frozenBy,
    basedOn:version.basedOn,
    snapshot:version.snapshot,
  };
}

export function buildFrozenVersion2027({cot,number,frozenAt,frozenBy,basedOn=null,note='',pdfContext,pdfClienteHtml}){
  if(!cot?.quoteUid) throw new Error('quoteUid requerido para congelar');
  const snapshotCot=deepClone2027(cot);
  snapshotCot.version='V'+number;
  const calc=calcCotizacion(snapshotCot);
  const missingCosts=getMissingCommercialCosts(snapshotCot);
  const commercialValidation=snapshotCot?.desgloseComercial?.enabled===true
    ? validateCommercialBreakdown(snapshotCot,calc.ventaTotal)
    : null;
  const commercialBreakdown=snapshotCot?.desgloseComercial?.enabled===true
    ? buildCommercialBreakdown(snapshotCot,calc.ventaTotal)
    : null;
  const snapshot={
    cot:snapshotCot,
    calc,
    commercialBreakdown,
    commercialBasisHash:commercialBasisHash(snapshotCot),
    pdfContext:deepClone2027(pdfContext||null),
    pdfClienteHtml:String(pdfClienteHtml||''),
    engineRef:ENGINE_REF_2027,
    warnings:{missingCosts:deepClone2027(missingCosts),commercialValidation:deepClone2027(commercialValidation)},
  };
  const version={
    quoteUid:cot.quoteUid,number,label:'V'+number,frozenAt,frozenBy,basedOn:Number.isInteger(basedOn)?basedOn:null,note:String(note||''),
    snapshot,
    integrity:'',
    states:{frozen:true,authorization:'no_iniciada',presented:false},
  };
  version.integrity=sha256Hex2027(canonicalJson2027(integrityPayload2027(version)));
  return deepFreeze2027(version);
}

export function verifyFrozenVersion2027(version){
  const expected=sha256Hex2027(canonicalJson2027(integrityPayload2027(version)));
  const currentCalc=calcCotizacion(version?.snapshot?.cot||{});
  const integrityOk=expected===version?.integrity;
  const calcOk=canonicalJson2027(currentCalc)===canonicalJson2027(version?.snapshot?.calc);
  return {ok:integrityOk&&calcOk,integrityOk,calcOk,expected,currentCalc,alert:integrityOk&&calcOk?'':VERSION_INTEGRITY_ALERT};
}

function comparableCot(cot){
  const x=deepClone2027(cot||{});
  delete x.version;
  delete x.basedOn;
  return x;
}

export function hasUnfrozenChanges2027(currentCot,latestVersion){
  if(!latestVersion) return true;
  return canonicalJson2027(comparableCot(currentCot))!==canonicalJson2027(comparableCot(latestVersion.snapshot?.cot||{}));
}

export function draftFromFrozenVersion2027({version,latestVersion,currentCot,currentHistory=[],user,at}){
  if(!version) throw new Error('versión requerida');
  const dirty=hasUnfrozenChanges2027(currentCot,latestVersion);
  const history=deepClone2027(currentHistory||[]);
  if(dirty){
    history.push({
      action:'discarded_draft_before_restore',at,by:user?.email||user?.name||user?.id||'admin',
      quoteUid:version.quoteUid,restoredFrom:version.number,draft:deepClone2027(currentCot)
    });
  }
  const draft=deepClone2027(version.snapshot.cot);
  draft.quoteUid=version.quoteUid;
  draft.basedOn=version.number;
  return {draft,history,discarded:dirty};
}
