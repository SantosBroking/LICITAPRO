import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDemoRequest, classifyPreviewExistingRequest } from './network_guard.js';

const origin='https://licitapro-git-lp2027-dev-001-broking1.vercel.app';

test('bloqueo de red demo es allowlist cerrada',()=>{
  assert.equal(classifyDemoRequest('/api/inbox-list',origin),'demo-api');
  assert.equal(classifyDemoRequest('/src/App.js',origin),'allow');
  assert.equal(classifyDemoRequest('https://esm.sh/react@18.2.0',origin),'allow');
  assert.equal(classifyDemoRequest('https://cdn.jsdelivr.net/npm/xlsx/file.js',origin),'allow');
  assert.equal(classifyDemoRequest('https://abc.supabase.co/rest/v1/projects',origin),'block');
  assert.equal(classifyDemoRequest('https://api.resend.com/emails',origin),'block');
  assert.equal(classifyDemoRequest('https://api.anthropic.com/v1/messages',origin),'block');
  assert.equal(classifyDemoRequest('https://example.com/anything',origin),'block');
});


test('PKG-03 bloquea Google APIs explícitamente',()=>{
 assert.equal(classifyDemoRequest('https://www.googleapis.com/drive/v3/files','https://preview.local'),'block');
 assert.equal(classifyDemoRequest('https://googleapis.com/x','https://preview.local'),'block');
});


test('preview con datos existentes simula APIs y permite Supabase Auth/lectura',()=>{
  assert.equal(classifyPreviewExistingRequest('/api/save-project',origin),'demo-api');
  assert.equal(classifyPreviewExistingRequest('https://abc.supabase.co/auth/v1/token',origin),'allow');
  assert.equal(classifyPreviewExistingRequest('https://abc.supabase.co/rest/v1/projects',origin),'allow');
  assert.equal(classifyPreviewExistingRequest('https://api.resend.com/emails',origin),'block');
  assert.equal(classifyPreviewExistingRequest('https://api.anthropic.com/v1/messages',origin),'block');
});
