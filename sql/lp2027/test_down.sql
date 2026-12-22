\set ON_ERROR_STOP on
DO $$ declare n int; begin
 select count(*) into n from information_schema.columns where table_schema='public' and table_name='quote' and column_name='quote_uid';
 if n<>0 then raise exception 'quote_uid remains after down'; end if;
 select count(*) into n from information_schema.columns where table_schema='public' and table_name='quote_version' and column_name='snapshot';
 if n<>0 then raise exception 'snapshot remains after down'; end if;
 select count(*) into n from information_schema.tables where table_schema='public' and table_name='lp_authorizers';
 if n<>0 then raise exception 'lp_authorizers remains after down'; end if;
 select count(*) into n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname='lp_freeze_quote_version';
 if n<>0 then raise exception 'freeze function remains after down'; end if;
 select count(*) into n from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relname='quote_version' and t.tgname='trg_quote_version_forbid_delete' and not t.tgisinternal;
 if n<>1 then raise exception 'original zero-delete trigger not restored'; end if;
end $$;
