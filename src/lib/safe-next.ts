const BASE = "http://app.invalid";
const AUTH_PATHS = ["/sign-in", "/two-factor"];

/**
 * The `next` redirect target after sign-in, limited to a path on this site.
 * Anything else (another origin, a scheme, protocol-relative or encoded
 * tricks) falls back to "/", so sign-in can never become an open redirect.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  let url: URL;
  let decoded: string;
  try {
    url = new URL(value, BASE);
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return "/";
  }
  if (url.origin !== BASE) return "/";
  if (decoded.startsWith("//") || decoded.includes("\\")) return "/";
  if (AUTH_PATHS.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return "/";
  return `${url.pathname}${url.search}`;
}
