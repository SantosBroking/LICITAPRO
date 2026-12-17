-- LP-2027-DEV-007 — reversión propuesta 006_documents.
drop trigger if exists trg_doc_requirements_append_only on public.doc_requirements;
drop trigger if exists trg_doc_links_append_only on public.doc_links;
drop function if exists public.lp2027_documents_append_only();
drop table if exists public.doc_requirements;
drop table if exists public.doc_links;
