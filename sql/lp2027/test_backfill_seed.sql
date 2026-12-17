\set ON_ERROR_STOP on
insert into public.projects(id,user_id,data) values
 ('dry-1','31daca2f-17ff-4ce1-83ca-99e2b31094b7','{"cotizacion":{"quoteUid":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","folio":"C1","partidas":[]}}'),
 ('dry-2','31daca2f-17ff-4ce1-83ca-99e2b31094b7','{"cotizacion":{"folio":"C2","partidas":[]}}'),
 ('dry-3','31daca2f-17ff-4ce1-83ca-99e2b31094b7','{"cotizacion":{"partidas":[{"activo":true,"cantidad":2}]}}'),
 ('dry-4','31daca2f-17ff-4ce1-83ca-99e2b31094b7','{"name":"sin cotizacion"}')
on conflict(id) do nothing;
