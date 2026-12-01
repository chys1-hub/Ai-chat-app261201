/** 같은 출처 /api 호출 공용 래퍼(클라이언트). 401이면 로그인 화면으로 보낸다. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "앱 서버에 연결할 수 없습니다.");
  }
  if (res.status === 401) {
    // 세션 만료: 전체 새로고침으로 메모리의 시크릿 값까지 비운다.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
    throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as ({ code?: string; message?: string } & T) | null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.code ?? "UNKNOWN", body?.message ?? `요청 실패 (${res.status})`);
  }
  return body as T;
}
