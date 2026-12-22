import test from 'node:test';import assert from 'node:assert/strict';
import {companyDirectoryV2,resolveCompanyV2,resolveProjectCompaniesV2,resolveQuoteIssuerV2,companyPdfFieldsV2,assertPdfIssuerV2} from './company_directory_v2.js';
const companies=[{id:'a',name:'BROKING',razonSocial:'BROKING DEMO',rfc:'DEMOA',address:'A',telefono:'1',logo:'demo-a-logo',pdfFooterV2:'Pie A'},{id:'b',name:'SATHRI',razonSocial:'SATHRI DEMO',rfc:'DEMOB',address:'B',correo:'b@example.invalid',logo:'demo-b-logo',pdfFooterV2:'Pie B'},{id:'c',name:'CORP MSMS'},{id:'d',name:'MSMS CORP'}];
test('B6 distinct company records, no fuzzy merging or unknown assignment',()=>{
 assert.equal(companyDirectoryV2(companies).length,4);
 assert.equal(resolveCompanyV2(companies,'','MSMS CORP').id,'d');assert.equal(resolveCompanyV2(companies,'','CORP MSMS').id,'c');
 assert.equal(resolveCompanyV2(companies,'','MSMS'),null);
 assert.equal(resolveCompanyV2([...companies,{id:'other',name:'SATHRI'}],'','SATHRI'),null);
 const p={company:'BROKING',empresaLicitante:'MSMS CORP',companyAlliesIdsV2:['c']};
 const roles=resolveProjectCompaniesV2(p,companies);
 assert.equal(roles.manager.id,'a');assert.equal(roles.bidder.id,'d');assert.equal(roles.allies[0].id,'c');
 assert.equal(resolveQuoteIssuerV2(p,{emitterIdV2:'b'},companies).id,'b');assert.equal(p.company,'BROKING');
});
test('B6 SATHRI PDF uses only SATHRI data; missing data blocks emission',()=>{
 const p={company:'BROKING',companyManagerIdV2:'a'},cot={emitterIdV2:'b'};
 const b=assertPdfIssuerV2(p,cot,companies[1]);assert.equal(b.razonSocial,'SATHRI DEMO');assert.equal(b.rfc,'DEMOB');assert.equal(b.logo,'demo-b-logo');assert.equal(b.pie,'Pie B');
 assert.throws(()=>assertPdfIssuerV2(p,cot,companies[0]));
 assert.throws(()=>assertPdfIssuerV2(p,cot,{...companies[1],rfc:''}),/RFC/);
 assert.equal(companyPdfFieldsV2(companies[2]).ok,false);
});
