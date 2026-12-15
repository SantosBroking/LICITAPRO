import test from 'node:test';
import assert from 'node:assert/strict';
import {getDocumentSource,getProjectDossier,getDocumentEvidence} from './docs_contracts2027.js';
import {getProjectEconomics,economicsLine2027} from './economics_contracts2027.js';

test('PKG-03 contrato documental no descarga y conserva accesibilidad',()=>{
 const x=getDocumentSource({kind:'drive',fileId:'fixture-1',sociedad:'BROKING',accessible:false,openUrl:'https://example.invalid'});
 assert.deepEqual(x,{kind:'drive',id:'fixture-1',sociedad:'BROKING',accessible:false,openUrl:null});
 const d=getProjectDossier({id:'p'},{documents:[{id:'d'}],requirements:[{id:'r'}]},{role:'empleado'});
 assert.equal(d.documents.length,1); assert.equal(d.requirements.length,1);
 const e=getDocumentEvidence({id:'p'},'factura_cliente',{evidence:[]},{role:'admin'});
 assert.equal(e.available,false);
});

test('PKG-03 economía devuelve null a empleado',()=>{
 assert.equal(getProjectEconomics({id:'p'},{layers:{}},{role:'empleado'}),null);
});

test('PKG-03 economía conserva null y nunca lo convierte en cero',()=>{
 const r=getProjectEconomics({id:'p'},{layers:{A:{contratada:{value:null,source:'dato inexistente'}}}},{role:'admin'});
 assert.equal(r.A.contratada.value,null);
 assert.notEqual(r.A.contratada.value,0);
 const l=economicsLine2027(null,'sin fuente');
 assert.equal(l.value,null);
});
