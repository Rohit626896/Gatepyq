-- Structural smoke check after applying migration. Does not replace two-user integration tests.
do $$ declare disabled int; writes int; begin
 select count(*) into disabled from pg_class where relnamespace='public'::regnamespace and relname in ('profiles','subjects','topics','questions','question_attempts','bookmarks','exam_papers','question_assets') and not relrowsecurity;
 if disabled<>0 then raise exception 'RLS disabled on app table'; end if;
 select count(*) into writes from pg_policies where schemaname='public' and tablename='question_attempts' and cmd<>'SELECT';
 if writes<>0 then raise exception 'Attempt writes must only use validated RPC'; end if;
 if has_function_privilege('anon','public.submit_answer(text,jsonb)','EXECUTE') then raise exception 'Anonymous role must not submit saved attempts'; end if;
 if has_table_privilege('anon','public.profiles','SELECT') then raise exception 'Anonymous role must not read profiles'; end if;
 if has_function_privilege('authenticated','public.import_question_batch(jsonb,jsonb,jsonb,jsonb,jsonb)','EXECUTE') then raise exception 'Students must not import question batches'; end if;
 if has_function_privilege('anon','public.get_my_latest_attempts(text,integer)','EXECUTE') then raise exception 'Anonymous role must not read saved attempts'; end if;
end $$;
