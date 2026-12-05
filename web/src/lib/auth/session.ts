import { DEMO_AUTH, supabase } from "./supabase";

/**
 * Where the access token comes from.
 *
 * - Demo mode (no Supabase project): a demo token, `demo:<user_id>`, kept in localStorage.
 *   The mock API reads it the way the real API reads the Supabase JWT: the organization and
 *   role come from the token, never from the request.
 * - With Supabase: the session's JWT. supabase-js keeps it and refreshes it before it expires.
 */
const KEY = "crm-session-token";

export async function getAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!DEMO_AUTH) {
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? null;
  }
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setDemoToken(userId: string) {
  localStorage.setItem(KEY, demoToken(userId));
}

export async function clearSession() {
  if (!DEMO_AUTH) {
    // Local scope: ends this browser's session even if the network call fails.
    await supabase().auth.signOut({ scope: "local" });
    return;
  }
  localStorage.removeItem(KEY);
}

export const demoToken = (userId: string) => `demo:${userId}`;
