/**
 * RFC 6570 URI 템플릿의 변수 추출과 확장(레벨 3까지: {var} {+var} {#var} {.var} {/var} {;var} {?var} {&var}).
 * 리소스 템플릿 입력 폼에서 쓴다.
 */

const EXPR = /\{([+#./;?&]?)([^}]+)\}/g;

function varNames(list: string): string[] {
  return list.split(",").map((v) => v.trim().replace(/(\*|:\d+)$/, "")).filter(Boolean);
}

export function templateVariables(template: string): string[] {
  const names = new Set<string>();
  for (const m of template.matchAll(EXPR)) varNames(m[2]).forEach((n) => names.add(n));
  return [...names];
}

const encodeReserved = (v: string) => encodeURI(v).replace(/%25([0-9A-F]{2})/gi, "%$1");

export function expandTemplate(template: string, values: Record<string, string>): string {
  return template.replace(EXPR, (_, op: string, list: string) => {
    const names = varNames(list).filter((n) => (values[n] ?? "") !== "");
    const enc = op === "+" || op === "#" ? encodeReserved : encodeURIComponent;
    const plain = names.map((n) => enc(values[n]));
    const named = names.map((n) => `${n}=${enc(values[n])}`);
    if (names.length === 0) return "";
    switch (op) {
      case "#":
        return `#${plain.join(",")}`;
      case ".":
        return `.${plain.join(".")}`;
      case "/":
        return `/${plain.join("/")}`;
      case ";":
        return `;${named.join(";")}`;
      case "?":
        return `?${named.join("&")}`;
      case "&":
        return `&${named.join("&")}`;
      default:
        return plain.join(",");
    }
  });
}
