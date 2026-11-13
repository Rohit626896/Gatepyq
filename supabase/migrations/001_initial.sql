-- Run in Supabase SQL Editor or via `supabase db push`.
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(display_name) between 1 and 60),
 avatar_url text,
 created_at timestamptz not null default now()
);
create table public.subjects (id text primary key, slug text not null unique, name text not null, description text not null default '', display_order int not null default 0);
create table public.topics (id text primary key, subject_id text not null references public.subjects(id), slug text not null, name text not null, display_order int not null default 0, unique(subject_id,slug), unique(id,subject_id));
create table public.questions (
 id text primary key,
 year int not null check(year between 1991 and 2100), paper text not null default 'CSE', session text not null,
 subject_id text not null references public.subjects(id), topic_id text not null,
 question_type text not null check(question_type in ('MCQ','MSQ','NAT')),
 marks int not null check(marks in (1,2)), question_text text not null check(length(question_text)>0),
 options jsonb not null default '[]', correct_answer jsonb not null,
 nat_range double precision[], explanation text not null,
 source text not null check(source in ('demo','verified')), source_url text,
 gateoverflow_url text, youtube_url text,
 content_fingerprint text not null unique,
 publication_status text not null default 'draft' check(publication_status in ('draft','published','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(topic_id,subject_id) references public.topics(id,subject_id),
 check(source <> 'verified' or source_url like 'https://%'),
 check(jsonb_typeof(options)='array' and jsonb_typeof(correct_answer)='array'),
 check((question_type='NAT' and array_length(nat_range,1)=2 and nat_range[1]<=nat_range[2]) or (question_type<>'NAT' and jsonb_array_length(options)>=2)),
 check(question_type<>'MCQ' or jsonb_array_length(correct_answer)=1)
);
create table public.question_attempts (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, question_id text not null references public.questions(id), submitted_answer jsonb not null, is_correct boolean not null, attempted_at timestamptz not null default clock_timestamp());
create table public.bookmarks (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, question_id text not null references public.questions(id), created_at timestamptz not null default now(), unique(user_id,question_id));
create index questions_filter_idx on public.questions(publication_status,subject_id,topic_id,year,question_type);
create index questions_year_idx on public.questions(year,session) where publication_status='published';
create index attempts_latest_idx on public.question_attempts(user_id,question_id,attempted_at desc);
create index bookmarks_user_idx on public.bookmarks(user_id);
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.question_attempts enable row level security;
alter table public.bookmarks enable row level security;
create policy "Own profile" on public.profiles for select to authenticated using((select auth.uid())=id);
create policy "Update own profile" on public.profiles for update to authenticated using((select auth.uid())=id) with check((select auth.uid())=id);
create policy "Public subjects" on public.subjects for select using(true);
create policy "Public topics" on public.topics for select using(true);
create policy "Published questions" on public.questions for select using(publication_status='published');
create policy "Own attempts" on public.question_attempts for select to authenticated using((select auth.uid())=user_id);
-- No direct insert/update/delete policy on attempts. Only the validated RPC may write.
create policy "Own bookmarks" on public.bookmarks for select to authenticated using((select auth.uid())=user_id);
create policy "Insert own bookmark" on public.bookmarks for insert to authenticated with check((select auth.uid())=user_id and exists(select 1 from public.questions q where q.id=question_id and q.publication_status='published'));
create policy "Delete own bookmark" on public.bookmarks for delete to authenticated using((select auth.uid())=user_id);
revoke all on public.profiles, public.subjects, public.topics, public.questions, public.question_attempts, public.bookmarks from anon, authenticated;
grant select on public.subjects, public.topics, public.questions to anon, authenticated;
grant select on public.profiles, public.question_attempts, public.bookmarks to authenticated;
grant update(display_name,avatar_url) on public.profiles to authenticated;
grant insert(user_id,question_id),delete on public.bookmarks to authenticated;
create function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,display_name) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),'Learner'),60));
 return new;
end; $$;
revoke all on function public.create_profile() from public;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.create_profile();
create function public.touch_question() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end; $$;
create trigger touch_question before update on public.questions for each row execute function public.touch_question();
create function public.submit_answer(p_question_id text,p_answer jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare q public.questions; a public.question_attempts; is_right boolean:=false; numeric_answer double precision; normalized jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in to save an attempt'; end if;
 if jsonb_typeof(p_answer)<>'array' or jsonb_array_length(p_answer) not between 1 and 20 then raise exception 'Invalid answer'; end if;
 if exists(select 1 from jsonb_array_elements(p_answer) v where jsonb_typeof(v)<>'string') then raise exception 'Answer values must be strings'; end if;
 select * into q from public.questions where id=p_question_id and publication_status='published';
 if not found then raise exception 'Published question not found'; end if;
 if q.question_type='NAT' then
  if jsonb_array_length(p_answer)<>1 or length(p_answer->>0)>100 or (p_answer->>0)!~ '^\s*[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\s*$' then raise exception 'Enter a finite numerical answer'; end if;
  begin numeric_answer:=(p_answer->>0)::double precision; exception when others then raise exception 'Number outside supported range'; end;
  is_right:=numeric_answer>=q.nat_range[1] and numeric_answer<=q.nat_range[2];
 else
  if q.question_type='MCQ' and jsonb_array_length(p_answer)<>1 then raise exception 'Select exactly one option'; end if;
  if exists(select 1 from jsonb_array_elements_text(p_answer) v where v!~ '^[0-9]+$' or length(v)>2) then raise exception 'Invalid option'; end if;
  if exists(select 1 from jsonb_array_elements_text(p_answer) v where v::int >=jsonb_array_length(q.options)) then raise exception 'Option outside range'; end if;
  select jsonb_agg(v order by v) into normalized from (select distinct value v from jsonb_array_elements_text(p_answer)) x;
  is_right:=normalized=(select jsonb_agg(value order by value) from jsonb_array_elements_text(q.correct_answer));
 end if;
 insert into public.question_attempts(user_id,question_id,submitted_answer,is_correct) values(auth.uid(),q.id,p_answer,is_right) returning * into a;
 return jsonb_build_object('id',a.id,'is_correct',a.is_correct,'attempted_at',a.attempted_at);
end; $$;
revoke all on function public.submit_answer(text,jsonb) from public,anon;
grant execute on function public.submit_answer(text,jsonb) to authenticated;
-- Future multiple-topic tagging: add question_topics(question_id,topic_id) while retaining primary topic_id.
