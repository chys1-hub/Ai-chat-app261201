-- 이 프로젝트는 public 테이블에 기본 권한을 자동 부여하지 않는다.
-- 업로드(upsert)에 필요한 최소 권한만 로그인 사용자(익명 포함)에게 준다. 행 범위는 RLS가 본인 행으로 제한한다.
-- anon 역할과 delete 권한은 주지 않는다.
grant select, insert, update on table
  public.chat_sessions,
  public.chat_messages,
  public.user_prefs,
  public.mcp_servers
to authenticated;
