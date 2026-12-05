import { USERS } from "@/mocks/seed";
import { BASE_PATH } from "@/lib/routing/base-path";

import { clearSession, setDemoToken } from "./session";
import { DEMO_AUTH, supabase } from "./supabase";

export { DEMO_AUTH };

/**
 * Sign-in adapter.
 * - With Supabase: magic link. Only invited users get one (sign-ups are closed: users are
 *   created by Yaguaretech's onboarding, see supabase/README.md), so an unknown email gets
 *   "no tiene acceso" instead of a new, organization-less account. The link comes back to
 *   /auth/callback, which opens the session.
 * - Demo mode: the email signs in directly as the matching demo user.
 */
export type SignInResult = { kind: "signed_in" } | { kind: "link_sent" } | { kind: "error"; message: string };

const NO_ACCESS = "Ese email no tiene acceso. Pedíselo al admin de tu inmobiliaria.";

/** Where the magic link lands (must be in the project's allowed redirect URLs). */
export function callbackUrl(origin: string) {
  const slash = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" ? "/" : "";
  return `${origin}${BASE_PATH}/auth/callback${slash}`;
}

/** Supabase Auth errors of signInWithOtp, as a Spanish message for the user. */
export function signInErrorMessage(error: { code?: string; status?: number; message?: string }): string {
  // shouldCreateUser: false on an email that is not a user.
  if (error.code === "otp_disabled" || error.code === "signup_disabled" || /signups not allowed/i.test(error.message ?? "")) return NO_ACCESS;
  if (error.code === "over_email_send_rate_limit" || error.status === 429) return "Pediste varios links seguidos. Esperá un minuto y probá de nuevo.";
  if (error.code === "email_address_invalid") return "Revisá el email.";
  return "No pudimos mandarte el link. Probá de nuevo en un rato.";
}

export async function signInWithEmail(email: string): Promise<SignInResult> {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { kind: "error", message: "Revisá el email." };
  if (DEMO_AUTH) {
    const user = USERS.find((u) => u.email === clean);
    if (!user) return { kind: "error", message: NO_ACCESS };
    setDemoToken(user.id);
    return { kind: "signed_in" };
  }
  try {
    const { error } = await supabase().auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: false, emailRedirectTo: callbackUrl(window.location.origin) },
    });
    return error ? { kind: "error", message: signInErrorMessage(error) } : { kind: "link_sent" };
  } catch {
    return { kind: "error", message: "No pudimos conectarnos. Revisá tu conexión y probá de nuevo." };
  }
}

export function signInAsDemoUser(userId: string) {
  setDemoToken(userId);
}

/** Demo users of an organization (for the quick picker). Empty outside demo mode. */
export function demoUsersFor(orgSlug: string | null) {
  if (!DEMO_AUTH) return [];
  const orgId = orgSlug === "solari" ? "org-solari" : orgSlug === "rioclaro" ? "org-rioclaro" : null;
  return USERS.filter((u) => u.active !== false && (!orgId || u.org_id === orgId));
}

export async function signOut() {
  await clearSession();
}
