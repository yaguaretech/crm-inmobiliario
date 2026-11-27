/**
 * Which organization's brand to show on the login screen.
 *
 * `solari.yaguaretech.net` → `solari`. On localhost or preview domains, `?org=solari` or
 * NEXT_PUBLIC_DEFAULT_ORG. The subdomain only picks the brand: once signed in, the
 * organization always comes from the user's membership (the token), never from here.
 */
export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "yaguaretech.net";

const RESERVED = new Set(["www", "app", "crm", "api"]);

export function slugFromHost(host: string, rootDomain = ROOT_DOMAIN): string | null {
  const h = host.split(":")[0]!.toLowerCase();
  if (!h.endsWith(`.${rootDomain}`)) return null;
  const sub = h.slice(0, -(rootDomain.length + 1));
  if (!sub || sub.includes(".") || RESERVED.has(sub)) return null;
  return sub;
}

export function resolveSlug(host: string, search: string): string | null {
  const fromQuery = new URLSearchParams(search).get("org");
  return fromQuery || slugFromHost(host) || process.env.NEXT_PUBLIC_DEFAULT_ORG || null;
}
