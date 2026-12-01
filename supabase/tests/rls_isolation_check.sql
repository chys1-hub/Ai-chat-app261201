-- RLS·함수 격리 점검(마이그레이션 아님). 대시보드 SQL Editor에서 실행한다.
-- 임시 사용자 A·B를 만들어 시나리오를 돌린 뒤 마지막에 예외를 던져 전부 롤백한다(DB에 아무것도 남지 않음).
-- 결과는 오류 메시지 "TEST_RESULT(rolled back): ..."로 표시된다. ALLOWED(!)가 하나도 없어야 정상.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  out text := '';
  n int;
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'rls-test-a@example.invalid', 'authenticated', 'authenticated'),
    (b, 'rls-test-b@example.invalid', 'authenticated', 'authenticated');

  -- 사용자 A: 저장, 재저장(메시지 교체), MCP 목록 교체
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.save_chat_room(r, 'A의 방', '[{"id":"m1","role":"user","content":"hi"},{"id":"m2","role":"assistant","content":"hello"}]'::jsonb);
  select count(*) into n from public.chat_messages where room_id = r; out := out || 'A save msgs=' || n || '(2)';
  perform public.save_chat_room(r, 'A의 방2', '[{"id":"m1","role":"user","content":"hi"}]'::jsonb);
  select count(*) into n from public.chat_messages where room_id = r; out := out || ' | A resave msgs=' || n || '(1)';
  perform public.replace_mcp_servers('[{"id":"s1","name":"srv","transport":"streamable-http","url":"https://x","header_keys":["Authorization"]}]'::jsonb);
  select count(*) into n from public.mcp_servers; out := out || ' | A mcp=' || n || '(1)';

  -- 사용자 B: A의 데이터가 보이거나 바뀌면 안 된다
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.chat_rooms; out := out || ' | B sees rooms=' || n || '(0)';
  select count(*) into n from public.mcp_servers; out := out || ' mcp=' || n || '(0)';
  begin
    perform public.save_chat_room(r, 'B 탈취', '[]'::jsonb);
    out := out || ' | B overwrite A room=ALLOWED(!)';
  exception when others then out := out || ' | B overwrite A room=blocked';
  end;
  begin
    insert into public.chat_messages (room_id, id, position, role, content) values (r, 'x', 9, 'user', 'inject');
    out := out || ' | B insert into A room=ALLOWED(!)';
  exception when others then out := out || ' | B insert into A room=blocked';
  end;
  delete from public.chat_rooms where id = r; get diagnostics n = row_count; out := out || ' | B delete A room rows=' || n || '(0)';

  -- 비로그인(anon): 읽기 불가
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  begin
    select count(*) into n from public.chat_rooms; out := out || ' | anon read=ALLOWED(!)';
  exception when others then out := out || ' | anon read=blocked';
  end;
  execute 'reset role';

  select count(*) into n from public.chat_messages where room_id = r; out := out || ' | A room intact msgs=' || n || '(1)';

  raise exception 'TEST_RESULT(rolled back): %', out;
end $$;
