-- 이메일 인증 회원별 채팅방·메시지·MCP 서버 메타 저장.
-- 앱은 이 테이블을 기본 저장소로 쓴다(브라우저는 /api만 호출, 서버가 publishable 키 + 사용자 세션으로 접근).
-- 이전 일회성 업로드 테이블(행 0개)은 이름을 legacy_*로 바꿔 비켜 둔다(삭제는 대시보드에서 따로).

alter table if exists public.chat_messages rename to legacy_chat_messages;
alter table if exists public.chat_sessions rename to legacy_chat_sessions;
alter table if exists public.user_prefs    rename to legacy_user_prefs;
alter table if exists public.mcp_servers   rename to legacy_mcp_servers;
-- 테이블 이름을 바꿔도 인덱스·PK 이름은 남으므로 새 테이블과 겹치는 것을 바꾼다.
alter index if exists public.chat_messages_session_idx rename to legacy_chat_messages_session_idx;
alter index if exists public.chat_messages_pkey rename to legacy_chat_messages_pkey;
alter index if exists public.mcp_servers_pkey rename to legacy_mcp_servers_pkey;

-- 채팅방
create table public.chat_rooms (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  title      text        not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index chat_rooms_user_updated_idx on public.chat_rooms (user_id, updated_at desc);

-- 메시지: (room_id, user_id) 복합 FK로 남의 방에 메시지를 넣을 수 없다.
create table public.chat_messages (
  room_id    uuid        not null,
  user_id    uuid        not null default auth.uid(),
  id         text        not null check (char_length(id) between 1 and 200),
  position   integer     not null check (position >= 0),
  role       text        not null check (role in ('user', 'assistant')),
  content    text        not null check (char_length(content) <= 100000),
  tool_calls jsonb,
  created_at timestamptz not null default now(),
  primary key (room_id, id),
  unique (room_id, position),
  foreign key (room_id, user_id) references public.chat_rooms (id, user_id) on delete cascade
);
create index chat_messages_user_idx on public.chat_messages (user_id);

-- MCP 서버 메타(env·헤더는 키 이름만, 값은 저장하지 않음)
create table public.mcp_servers (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null check (char_length(id) between 1 and 200),
  name        text        not null check (char_length(name) between 1 and 100),
  transport   text        not null check (transport in ('stdio', 'streamable-http')),
  command     text        not null default '',
  args        jsonb       not null default '[]'::jsonb,
  env_keys    text[]      not null default '{}',
  url         text        not null default '',
  header_keys text[]      not null default '{}',
  position    integer     not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- RLS: 로그인 사용자는 자기 행만
alter table public.chat_rooms    enable row level security;
alter table public.chat_messages enable row level security;
alter table public.mcp_servers   enable row level security;

create policy "rooms select own" on public.chat_rooms for select to authenticated using (user_id = (select auth.uid()));
create policy "rooms insert own" on public.chat_rooms for insert to authenticated with check (user_id = (select auth.uid()));
create policy "rooms update own" on public.chat_rooms for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "rooms delete own" on public.chat_rooms for delete to authenticated using (user_id = (select auth.uid()));

create policy "messages select own" on public.chat_messages for select to authenticated using (user_id = (select auth.uid()));
create policy "messages insert own" on public.chat_messages for insert to authenticated with check (user_id = (select auth.uid()));
create policy "messages update own" on public.chat_messages for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "messages delete own" on public.chat_messages for delete to authenticated using (user_id = (select auth.uid()));

create policy "mcp select own" on public.mcp_servers for select to authenticated using (user_id = (select auth.uid()));
create policy "mcp insert own" on public.mcp_servers for insert to authenticated with check (user_id = (select auth.uid()));
create policy "mcp update own" on public.mcp_servers for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "mcp delete own" on public.mcp_servers for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.chat_rooms, public.chat_messages, public.mcp_servers from anon;
grant select, insert, update, delete on public.chat_rooms, public.chat_messages, public.mcp_servers to authenticated;

-- 채팅방 저장: 방 upsert + 메시지 전체 교체를 한 트랜잭션으로. security invoker라 RLS가 그대로 적용된다.
create or replace function public.save_chat_room(p_room uuid, p_title text, p_messages jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.chat_rooms (id, user_id, title, updated_at)
  values (p_room, auth.uid(), p_title, now())
  on conflict (id) do update set title = excluded.title, updated_at = now()
  where public.chat_rooms.user_id = auth.uid();
  if not found then
    raise exception 'room not found' using errcode = '42501'; -- 남의 방 id
  end if;

  delete from public.chat_messages where room_id = p_room;

  insert into public.chat_messages (room_id, user_id, id, position, role, content, tool_calls)
  select p_room, auth.uid(), e.value ->> 'id', (e.ord - 1)::integer, e.value ->> 'role', e.value ->> 'content',
         nullif(e.value -> 'tool_calls', 'null'::jsonb)
  from jsonb_array_elements(p_messages) with ordinality as e(value, ord);
end;
$$;

-- MCP 서버 목록 전체 교체
create or replace function public.replace_mcp_servers(p_servers jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  delete from public.mcp_servers where user_id = auth.uid();

  insert into public.mcp_servers (user_id, id, name, transport, command, args, env_keys, url, header_keys, position)
  select auth.uid(), s.value ->> 'id', s.value ->> 'name', s.value ->> 'transport',
         coalesce(s.value ->> 'command', ''), coalesce(s.value -> 'args', '[]'::jsonb),
         array(select jsonb_array_elements_text(coalesce(s.value -> 'env_keys', '[]'::jsonb))),
         coalesce(s.value ->> 'url', ''),
         array(select jsonb_array_elements_text(coalesce(s.value -> 'header_keys', '[]'::jsonb))),
         (s.ord - 1)::integer
  from jsonb_array_elements(p_servers) with ordinality as s(value, ord);
end;
$$;

revoke all on function public.save_chat_room(uuid, text, jsonb) from public, anon;
revoke all on function public.replace_mcp_servers(jsonb) from public, anon;
grant execute on function public.save_chat_room(uuid, text, jsonb) to authenticated;
grant execute on function public.replace_mcp_servers(jsonb) to authenticated;
