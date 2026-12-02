-- Preserve accepted alternatives in supplied keys. MCQs still accept exactly
-- one submitted option; numerical bounds are a union of [min,max] pairs.
-- Existing questions, attempts, profiles and bookmarks are retained.
do $$
declare item record;
begin
  for item in
    select conname from pg_constraint
    where conrelid = 'public.questions'::regclass and contype = 'c'
      and conname <> 'questions_valid_answer_check'
      and pg_get_constraintdef(oid) like '%question_type%'
      and (pg_get_constraintdef(oid) like '%nat_range%' or pg_get_constraintdef(oid) like '%correct_answer%')
  loop
    execute format('alter table public.questions drop constraint %I', item.conname);
  end loop;
end; $$;

create or replace function private.accepts_numerical_answer(value double precision, bounds double precision[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_or(value >= bounds[i] and value <= bounds[i + 1]), false)
  from generate_series(1, coalesce(array_length(bounds, 1), 0), 2) as i;
$$;
revoke all on function private.accepts_numerical_answer(double precision, double precision[]) from public, anon, authenticated;
grant execute on function private.accepts_numerical_answer(double precision, double precision[]) to service_role;

create or replace function private.valid_question_answer(kind text, choices jsonb, answer jsonb, bounds double precision[])
returns boolean language plpgsql immutable set search_path = '' as $$
declare item text; number_value double precision; i integer;
begin
  if kind is null or choices is null or answer is null
    or jsonb_typeof(choices) <> 'array' or jsonb_typeof(answer) <> 'array' then return false; end if;
  if exists (select 1 from jsonb_array_elements(choices) v where jsonb_typeof(v) <> 'string' or length(trim(v #>> '{}')) = 0)
    or exists (select 1 from jsonb_array_elements(answer) v where jsonb_typeof(v) <> 'string') then return false; end if;
  if kind = 'NAT' then
    if jsonb_array_length(choices) <> 0 or jsonb_array_length(answer) <> 1
      or bounds is null or array_ndims(bounds) <> 1 or array_lower(bounds, 1) <> 1
      or array_length(bounds, 1) not between 2 and 40 or array_length(bounds, 1) % 2 <> 0
      or (answer ->> 0) !~ '^\s*[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\s*$' then return false; end if;
    for i in 1..array_length(bounds, 1) by 2 loop
      if bounds[i] is null or bounds[i + 1] is null
        or not (bounds[i] > '-Infinity'::float8 and bounds[i + 1] < 'Infinity'::float8 and bounds[i] <= bounds[i + 1]) then return false; end if;
    end loop;
    number_value := (answer ->> 0)::double precision;
    return private.accepts_numerical_answer(number_value, bounds);
  end if;
  if kind not in ('MCQ', 'MSQ') or bounds is not null
    or jsonb_array_length(choices) not between 2 and 20
    or jsonb_array_length(answer) not between 1 and jsonb_array_length(choices) then return false; end if;
  if (select count(distinct value) from jsonb_array_elements_text(answer)) <> jsonb_array_length(answer) then return false; end if;
  for item in select value from jsonb_array_elements_text(answer) loop
    if item !~ '^(0|[1-9][0-9]?)$' or item::integer >= jsonb_array_length(choices) then return false; end if;
  end loop;
  return true;
exception when others then return false;
end; $$;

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
    is_right := private.accepts_numerical_answer(numeric_answer, q.nat_range);
  else
    if q.question_type = 'MCQ' and jsonb_array_length(p_answer) <> 1 then raise exception 'Select exactly one option'; end if;
    if exists (select 1 from jsonb_array_elements_text(p_answer) v where v !~ '^(0|[1-9][0-9]?)$') then raise exception 'Invalid option'; end if;
    if exists (select 1 from jsonb_array_elements_text(p_answer) v where v::integer >= jsonb_array_length(q.options)) then raise exception 'Option outside range'; end if;
    if (select count(distinct value) from jsonb_array_elements_text(p_answer)) <> jsonb_array_length(p_answer) then raise exception 'Duplicate options'; end if;
    if q.question_type = 'MCQ' then
      is_right := q.correct_answer ? (p_answer ->> 0);
    else
      select jsonb_agg(value order by value) into normalized from jsonb_array_elements_text(p_answer);
      is_right := normalized = (select jsonb_agg(value order by value) from jsonb_array_elements_text(q.correct_answer));
    end if;
  end if;
  insert into public.question_attempts(user_id, question_id, submitted_answer, is_correct)
    values (auth.uid(), q.id, p_answer, is_right) returning * into a;
  return jsonb_build_object('id', a.id, 'is_correct', a.is_correct, 'attempted_at', a.attempted_at);
end; $$;
revoke all on function public.submit_answer(text, jsonb) from public, anon;
grant execute on function public.submit_answer(text, jsonb) to authenticated;
