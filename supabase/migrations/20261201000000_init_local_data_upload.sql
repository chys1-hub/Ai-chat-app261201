-- ai-chat-app: localStorage 데이터를 일회성으로 올려 두는 테이블.
-- 소유자는 Supabase Auth 사용자(익명 로그인 포함). RLS로 본인 행만 읽고 쓴다.
-- 시크릿(env·헤더 값)은 저장하지 않는다: MCP 서버는 키 이름만 둔다.

-- 채팅 세션 (localStorage: ai-chat:sessions:v1)
create table if not exists public.chat_sessions (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  title      text        not null,
  updated_at timestamptz not null,
  uploaded_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 채팅 메시지 (세션의 messages[]; 도구 호출 카드는 jsonb)
create table if not exists public.chat_messages (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  session_id text    not null,
  id         text    not null,
  position   integer not null,
  role       text    not null check (role in ('user', 'assistant')),
  content    text    not null,
  tool_calls jsonb,
  primary key (user_id, id),
  foreign key (user_id, session_id) references public.chat_sessions (user_id, id) on delete cascade
);

create index if not exists chat_messages_session_idx
  on public.chat_messages (user_id, session_id, position);

-- 사용자 설정 (localStorage: ai-chat:active:v1)
create table if not exists public.user_prefs (
  user_id           uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  active_session_id text,
  updated_at        timestamptz not null default now()
);

-- MCP 서버 메타 (localStorage: ai-chat:mcp-servers:v1, 값 없이 키 이름만)
create table if not exists public.mcp_servers (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          text        not null,
  name        text        not null,
  transport   text        not null check (transport in ('stdio', 'streamable-http')),
  command     text        not null default '',
  args        jsonb       not null default '[]'::jsonb,
  env_keys    text[]      not null default '{}',
  url         text        not null default '',
  header_keys text[]      not null default '{}',
  uploaded_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- RLS: 로그인한 사용자(익명 포함)는 자기 행만 접근
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.user_prefs    enable row level security;
alter table public.mcp_servers   enable row level security;

create policy "own chat_sessions" on public.chat_sessions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own chat_messages" on public.chat_messages
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own user_prefs" on public.user_prefs
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own mcp_servers" on public.mcp_servers
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
