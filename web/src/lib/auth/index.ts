import { USERS } from "@/mocks/seed";

import { clearAccessToken, demoToken, setAccessToken } from "./session";

/**
 * Sign-in adapter. Supabase magic link is not wired yet (no project), so in demo mode the
 * email signs in directly as the matching demo user. When Supabase is set up:
 * - signInWithEmail → supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })
 *   and the page shows "te mandamos un link";
 * - /auth/callback exchanges the code and the session token replaces the demo token.
 */
export const DEMO_AUTH = !process.env.NEXT_PUBLIC_SUPABASE_URL;

export type SignInResult = { kind: "signed_in" } | { kind: "link_sent" } | { kind: "error"; message: string };

export async function signInWithEmail(email: string): Promise<SignInResult> {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { kind: "error", message: "Revisá el email." };
  if (DEMO_AUTH) {
    const user = USERS.find((u) => u.email === clean);
    if (!user) return { kind: "error", message: "Ese email no tiene acceso. Pedíselo al admin de tu inmobiliaria." };
    setAccessToken(demoToken(user.id));
    return { kind: "signed_in" };
  }
  return { kind: "error", message: "El ingreso con link todavía no está configurado." };
}

export function signInAsDemoUser(userId: string) {
  setAccessToken(demoToken(userId));
}

/** Demo users of an organization (for the quick picker). Empty outside demo mode. */
export function demoUsersFor(orgSlug: string | null) {
  if (!DEMO_AUTH) return [];
  const orgId = orgSlug === "solari" ? "org-solari" : orgSlug === "rioclaro" ? "org-rioclaro" : null;
  return USERS.filter((u) => !orgId || u.org_id === orgId);
}

export function signOut() {
  clearAccessToken();
}
