import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Without a Supabase project the app signs in with demo users (and the mock API). */
export const DEMO_AUTH = !URL;

let client: SupabaseClient | null = null;

/**
 * Supabase Auth client, created on first use in the browser.
 *
 * Implicit flow on purpose: the magic link carries the session in the URL fragment, so it
 * works when the agent opens the email on another device or browser than the one that
 * asked for it. PKCE would need the same browser (it keeps a code verifier locally).
 */
export function supabase(): SupabaseClient {
  if (DEMO_AUTH || !ANON_KEY) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)");
  client ??= createClient(URL!, ANON_KEY, {
    auth: { flowType: "implicit", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}
