/**
 * Session storage for the access token.
 *
 * Today (no Supabase project yet) the token is a demo token, `demo:<user_id>`, that the
 * mock API reads the same way the real API will read the Supabase JWT: the organization
 * and role come from the token, never from the request.
 * When Supabase is set up, `getAccessToken` reads `supabase.auth.getSession()` instead and
 * the magic link replaces the demo user picker (see the adapter notes in lib/auth/index.ts).
 */
const KEY = "crm-session-token";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string) {
  localStorage.setItem(KEY, token);
}

export function clearAccessToken() {
  localStorage.removeItem(KEY);
}

export const demoToken = (userId: string) => `demo:${userId}`;
