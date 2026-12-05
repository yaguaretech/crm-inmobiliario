import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signInErrorMessage } from "./index";

// The auth mode is read from NEXT_PUBLIC_SUPABASE_URL when the module loads, so each mode
// re-imports the modules after setting the environment (that is why the imports below are dynamic).
const signInWithOtp = vi.fn();
const signOut = vi.fn();
const getSession = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ auth: { signInWithOtp, signOut, getSession } })),
}));

async function loadWithSupabase() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  vi.resetModules();
  return { auth: await import("./index"), session: await import("./session") };
}

beforeEach(() => {
  vi.stubGlobal("window", { location: { origin: "https://solari.yaguaretech.net" } });
  signInWithOtp.mockReset();
  signOut.mockReset();
  getSession.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("ingreso con Supabase (magic link)", () => {
  it("pide el link sin crear usuarios y con la vuelta a /auth/callback", async () => {
    signInWithOtp.mockResolvedValue({ error: null });
    const { auth } = await loadWithSupabase();
    expect(await auth.signInWithEmail("  Laura@Solari.com ")).toEqual({ kind: "link_sent" });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "laura@solari.com",
      options: { shouldCreateUser: false, emailRedirectTo: "https://solari.yaguaretech.net/auth/callback" },
    });
  });

  it("un email que no es usuario no recibe link: «no tiene acceso»", async () => {
    signInWithOtp.mockResolvedValue({ error: { code: "otp_disabled", status: 422, message: "Signups not allowed for otp" } });
    const { auth } = await loadWithSupabase();
    expect(await auth.signInWithEmail("nadie@otra.com")).toEqual({ kind: "error", message: expect.stringContaining("no tiene acceso") });
  });

  it("sin conexión muestra un error en español, no una excepción", async () => {
    signInWithOtp.mockRejectedValue(new TypeError("Failed to fetch"));
    const { auth } = await loadWithSupabase();
    expect(await auth.signInWithEmail("laura@solari.com")).toEqual({ kind: "error", message: expect.stringContaining("conectarnos") });
  });

  it("el token de cada pedido sale de la sesión de Supabase, y salir la cierra", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "jwt-123" } } });
    const { auth, session } = await loadWithSupabase();
    expect(await session.getAccessToken()).toBe("jwt-123");
    await auth.signOut();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(auth.demoUsersFor("solari")).toEqual([]);
  });
});

describe("modo demo (sin Supabase)", () => {
  it("entra con el usuario de prueba y no llama a Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.resetModules();
    const auth = await import("./index");
    const session = await import("./session");
    expect(await auth.signInWithEmail("carlos@solari.demo")).toEqual({ kind: "signed_in" });
    expect(await session.getAccessToken()).toBe("demo:usr-solari-a1");
    expect((await auth.signInWithEmail("nadie@otra.com")).kind).toBe("error");
    await auth.signOut();
    expect(await session.getAccessToken()).toBeNull();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });
});

describe("Supabase a medio configurar", () => {
  it("una URL sin anon key queda en modo demo en vez de fallar en cada pedido", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.resetModules();
      const auth = await import("./index");
      expect(auth.DEMO_AUTH).toBe(true);
      expect(await auth.signInWithEmail("carlos@solari.demo")).toEqual({ kind: "signed_in" });
      expect(error).toHaveBeenCalledWith(expect.stringContaining("NEXT_PUBLIC_SUPABASE_ANON_KEY"));
    } finally {
      error.mockRestore();
    }
  });
});

describe("signInErrorMessage", () => {
  it("traduce los errores de Supabase Auth", () => {
    expect(signInErrorMessage({ message: "Signups not allowed for otp" })).toContain("no tiene acceso");
    expect(signInErrorMessage({ code: "over_email_send_rate_limit", status: 429 })).toContain("Esperá un minuto");
    expect(signInErrorMessage({ code: "email_address_invalid" })).toBe("Revisá el email.");
    expect(signInErrorMessage({ code: "unexpected_failure", status: 500, message: "boom" })).not.toContain("boom");
  });
});
