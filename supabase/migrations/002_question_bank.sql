-- Additive upgrade: retain the original questions, accounts, attempts and bookmarks.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

-- Namespace topic IDs while retaining existing question references.
alter table public.questions drop constraint questions_topic_id_subject_id_fkey;
alter table public.questions add constraint questions_topic_id_subject_id_fkey
  foreign key (topic_id, subject_id) references public.topics (id, subject_id) on update cascade;
update public.topics set id = subject_id || '--' || slug where id <> subject_id || '--' || slug;

create table public.exam_papers (
  id text primary key,
  exam_code text not null default 'GATE' check (exam_code = 'GATE'),
  paper_code text not null default 'CSE',
  year integer not null check (year between 1991 and 2100),
  session text not null check (length(session) between 1 and 100),
  title text not null,
  source_url text check (source_url is null or source_url like 'https://%'),
  created_at timestamptz not null default now(),
  unique (paper_code, year, session),
  unique (id, year, paper_code, session)
);

insert into public.exam_papers (id, paper_code, year, session, title)
select distinct
  'gate-' || lower(paper) || '-' || year || '-' || trim(both '-' from lower(regexp_replace(session, '[^a-zA-Z0-9]+', '-', 'g'))),
  paper, year, session, 'GATE ' || paper || ' ' || year || ' ' || session
from public.questions;

alter table public.questions
  add column paper_id text,
  add column paper_section text check (paper_section in ('General Aptitude', 'Computer Science')),
  add column original_number integer check (original_number between 1 and 100),
  add column section_order integer generated always as
    (case when paper_section = 'General Aptitude' then 0 else 1 end) stored,
  add column search_document tsvector generated always as
    (to_tsvector('simple', question_text || ' ' || subject_id || ' ' || topic_id)) stored;

update public.questions set paper_id =
  'gate-' || lower(paper) || '-' || year || '-' || trim(both '-' from lower(regexp_replace(session, '[^a-zA-Z0-9]+', '-', 'g')));
alter table public.questions alter column paper_id set not null;
alter table public.questions
  add constraint questions_paper_fkey foreign key (paper_id, year, paper, session)
    references public.exam_papers (id, year, paper_code, session),
  add constraint questions_paper_number_key unique (paper_id, paper_section, original_number);

alter table public.questions drop constraint questions_source_check;
alter table public.questions add constraint questions_source_check
  check (source in ('demo', 'verified', 'imported'));
alter table public.questions add constraint questions_source_url_check
  check (source = 'demo' or (source_url is not null and source_url like 'https://%'));
alter table public.questions add constraint questions_imported_number_check
  check (source <> 'imported' or (paper_section is not null and original_number is not null));
-- The same question may legitimately appear in a different year's paper.
alter table public.questions drop constraint questions_content_fingerprint_key;
alter table public.questions add constraint questions_paper_fingerprint_key unique (paper_id, content_fingerprint);

create function private.valid_question_answer(kind text, choices jsonb, answer jsonb, bounds double precision[])
returns boolean language plpgsql immutable set search_path = '' as $$
declare item text; number_value double precision;
begin
  if kind is null or choices is null or answer is null
    or jsonb_typeof(choices) <> 'array' or jsonb_typeof(answer) <> 'array' then return false; end if;
  if exists (select 1 from jsonb_array_elements(choices) v where jsonb_typeof(v) <> 'string' or length(trim(v #>> '{}')) = 0)
    or exists (select 1 from jsonb_array_elements(answer) v where jsonb_typeof(v) <> 'string') then return false; end if;
  if kind = 'NAT' then
    if jsonb_array_length(choices) <> 0 or jsonb_array_length(answer) <> 1
      or bounds is null or array_ndims(bounds) <> 1 or array_lower(bounds, 1) <> 1 or array_length(bounds, 1) <> 2
      or bounds[1] is null or bounds[2] is null
      or not (bounds[1] > '-Infinity'::float8 and bounds[2] < 'Infinity'::float8 and bounds[1] <= bounds[2])
      or (answer ->> 0) !~ '^\s*[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\s*$' then return false; end if;
    number_value := (answer ->> 0)::double precision;
    return number_value >= bounds[1] and number_value <= bounds[2];
  end if;
  if kind not in ('MCQ', 'MSQ') or bounds is not null
    or jsonb_array_length(choices) not between 2 and 20
    or jsonb_array_length(answer) not between 1 and jsonb_array_length(choices)
    or (kind = 'MCQ' and jsonb_array_length(answer) <> 1) then return false; end if;
  if (select count(distinct value) from jsonb_array_elements_text(answer)) <> jsonb_array_length(answer) then return false; end if;
  for item in select value from jsonb_array_elements_text(answer) loop
    if item !~ '^(0|[1-9][0-9]?)$' then return false; end if;
    if item::integer >= jsonb_array_length(choices) then return false; end if;
  end loop;
  return true;
exception when others then return false;
end; $$;
revoke all on function private.valid_question_answer(text, jsonb, jsonb, double precision[]) from public, anon, authenticated;
grant execute on function private.valid_question_answer(text, jsonb, jsonb, double precision[]) to service_role;
alter table public.questions add constraint questions_valid_answer_check
  check (private.valid_question_answer(question_type, options, correct_answer, nat_range));

create table public.question_assets (
  id uuid primary key default gen_random_uuid(),
  question_id text not null references public.questions(id) on delete cascade,
  bucket_name text not null default 'question-assets' check (bucket_name = 'question-assets'),
  storage_path text not null check (length(storage_path) between 1 and 500 and storage_path !~ '(^/|(^|/)\.\.(/|$))'),
  alt_text text not null default '',
  created_at timestamptz not null default now(),
  unique (question_id, bucket_name, storage_path)
);
create index questions_search_idx on public.questions using gin (search_document) where publication_status = 'published';
create index questions_catalogue_idx on public.questions (year desc, section_order, original_number, id) where publication_status = 'published';
create index questions_paper_idx on public.questions (paper_id);
create index assets_question_idx on public.question_assets (question_id);
create index attempts_latest_tiebreak_idx on public.question_attempts (user_id, question_id, attempted_at desc, id desc);
create index bookmarks_question_idx on public.bookmarks (question_id);
alter table public.exam_papers enable row level security;
alter table public.question_assets enable row level security;
create policy "Papers with published questions" on public.exam_papers for select to anon, authenticated
  using (exists (select 1 from public.questions q where q.paper_id = exam_papers.id and q.publication_status = 'published'));
create policy "Assets of published questions" on public.question_assets for select to anon, authenticated
  using (exists (select 1 from public.questions q where q.id = question_assets.question_id and q.publication_status = 'published'));
revoke all on public.exam_papers, public.question_assets from anon, authenticated;
grant select on public.exam_papers, public.question_assets to anon, authenticated;
grant all on public.profiles, public.subjects, public.topics, public.questions,
  public.question_attempts, public.bookmarks, public.exam_papers, public.question_assets to service_role;

-- Only the trusted import script can call this atomic import. Duplicates abort the whole batch.
create function public.import_question_batch(p_subjects jsonb, p_topics jsonb, p_papers jsonb, p_questions jsonb, p_assets jsonb default '[]')
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted_count integer;
begin
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 1000 then
    raise exception 'Import between 1 and 1000 questions per batch';
  end if;
  insert into public.subjects (id, slug, name, description, display_order)
    select id, slug, name, description, display_order from jsonb_to_recordset(p_subjects)
      as s(id text, slug text, name text, description text, display_order integer)
    on conflict (id) do update set slug = excluded.slug, name = excluded.name, description = excluded.description, display_order = excluded.display_order;
  insert into public.topics (id, subject_id, slug, name, display_order)
    select id, subject_id, slug, name, display_order from jsonb_to_recordset(p_topics)
      as t(id text, subject_id text, slug text, name text, display_order integer)
    on conflict (id) do update set slug = excluded.slug, name = excluded.name, display_order = excluded.display_order;
  insert into public.exam_papers (id, paper_code, year, session, title)
    select id, paper_code, year, session, title from jsonb_to_recordset(p_papers)
      as p(id text, paper_code text, year integer, session text, title text)
    on conflict (id) do nothing;
  insert into public.questions (id, paper_id, year, paper, session, subject_id, topic_id, question_type, marks,
    question_text, options, correct_answer, nat_range, explanation, source, source_url,
    gateoverflow_url, youtube_url, content_fingerprint, publication_status, paper_section, original_number)
  select id, paper_id, year, paper, session, subject_id, topic_id, question_type, marks,
    question_text, options, correct_answer, nat_range, explanation, source, source_url,
    gateoverflow_url, youtube_url, content_fingerprint, publication_status, paper_section, original_number
  from jsonb_to_recordset(p_questions) as q(id text, paper_id text, year integer, paper text, session text,
    subject_id text, topic_id text, question_type text, marks integer, question_text text, options jsonb,
    correct_answer jsonb, nat_range double precision[], explanation text, source text, source_url text,
    gateoverflow_url text, youtube_url text, content_fingerprint text, publication_status text,
    paper_section text, original_number integer);
  get diagnostics inserted_count = row_count;
  insert into public.question_assets (question_id, bucket_name, storage_path, alt_text)
    select question_id, bucket_name, storage_path, alt_text from jsonb_to_recordset(p_assets)
      as a(question_id text, bucket_name text, storage_path text, alt_text text);
  return inserted_count;
end; $$;
revoke all on function public.import_question_batch(jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.import_question_batch(jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

-- Return one attempt per question, instead of downloading an unbounded retry history.
create function public.get_my_latest_attempts(p_after text default '', p_limit integer default 500)
returns setof public.question_attempts language sql stable security invoker set search_path = '' as $$
  select distinct on (a.question_id) a.*
  from public.question_attempts a join public.questions q on q.id = a.question_id
  where a.user_id = (select auth.uid()) and q.publication_status = 'published'
    and a.question_id > coalesce(p_after, '')
  order by a.question_id, a.attempted_at desc, a.id desc
  limit least(greatest(coalesce(p_limit, 500), 1), 500);
$$;
revoke all on function public.get_my_latest_attempts(text, integer) from public, anon;
grant execute on function public.get_my_latest_attempts(text, integer) to authenticated;

create function public.get_my_progress()
returns table (subject_id text, topic_id text, total bigint, attempted bigint, correct bigint)
language sql stable security invoker set search_path = '' as $$
  with latest as (
    select distinct on (a.question_id) a.question_id, a.is_correct
    from public.question_attempts a where a.user_id = (select auth.uid())
    order by a.question_id, a.attempted_at desc, a.id desc
  )
  select q.subject_id, q.topic_id, count(*), count(l.question_id), count(*) filter (where l.is_correct)
  from public.questions q left join latest l on l.question_id = q.id
  where q.publication_status = 'published'
  group by grouping sets ((), (q.subject_id), (q.subject_id, q.topic_id));
$$;
revoke all on function public.get_my_progress() from public, anon;
grant execute on function public.get_my_progress() to authenticated;

-- Validate nulls and duplicate option indices before storing any attempt.
create or replace function public.submit_answer(p_question_id text, p_answer jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.questions; a public.question_attempts; is_right boolean := false; numeric_answer double precision; normalized jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to save an attempt'; end if;
  if p_answer is null or jsonb_typeof(p_answer) <> 'array' then raise exception 'Answer must be an array'; end if;
  if jsonb_array_length(p_answer) not between 1 and 20
    or exists (select 1 from jsonb_array_elements(p_answer) v where jsonb_typeof(v) <> 'string') then raise exception 'Invalid answer'; end if;
  select * into q from public.questions where id = p_question_id and publication_status = 'published';
  if not found then raise exception 'Published question not found'; end if;
  if q.question_type = 'NAT' then
    if jsonb_array_length(p_answer) <> 1 or length(p_answer ->> 0) > 100
      or (p_answer ->> 0) !~ '^\s*[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\s*$' then raise exception 'Enter a finite numerical answer'; end if;
    begin numeric_answer := (p_answer ->> 0)::double precision;
    exception when others then raise exception 'Number outside supported range'; end;
    is_right := numeric_answer >= q.nat_range[1] and numeric_answer <= q.nat_range[2];
  else
    if q.question_type = 'MCQ' and jsonb_array_length(p_answer) <> 1 then raise exception 'Select exactly one option'; end if;
    if exists (select 1 from jsonb_array_elements_text(p_answer) v where v !~ '^(0|[1-9][0-9]?)$') then raise exception 'Invalid option'; end if;
    if exists (select 1 from jsonb_array_elements_text(p_answer) v where v::integer >= jsonb_array_length(q.options)) then raise exception 'Option outside range'; end if;
    if (select count(distinct value) from jsonb_array_elements_text(p_answer)) <> jsonb_array_length(p_answer) then raise exception 'Duplicate options'; end if;
    select jsonb_agg(value order by value) into normalized from jsonb_array_elements_text(p_answer);
    is_right := normalized = (select jsonb_agg(value order by value) from jsonb_array_elements_text(q.correct_answer));
  end if;
  insert into public.question_attempts(user_id, question_id, submitted_answer, is_correct)
    values (auth.uid(), q.id, p_answer, is_right) returning * into a;
  return jsonb_build_object('id', a.id, 'is_correct', a.is_correct, 'attempted_at', a.attempted_at);
end; $$;
revoke all on function public.submit_answer(text, jsonb) from public, anon;
grant execute on function public.submit_answer(text, jsonb) to authenticated;

-- Backfill profiles if this database already has authenticated users.
insert into public.profiles (id, display_name)
select id, left(coalesce(nullif(trim(raw_user_meta_data ->> 'display_name'), ''), 'Learner'), 60)
from auth.users on conflict (id) do nothing;
