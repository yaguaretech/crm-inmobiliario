"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { usePublicBranding } from "@/lib/api/queries";
import { DEMO_AUTH, demoUsersFor, signInAsDemoUser, signInWithEmail } from "@/lib/auth";
import { cn } from "@/lib/format";
import { resolveSlug } from "@/lib/tenant/slug";
import { applyBrand } from "@/lib/tenant/theme";

const ROLE: Record<string, string> = { admin: "Admin", agent: "Asesor" };

export default function SignInPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [slug, setSlug] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setSlug(resolveSlug(window.location.host, window.location.search)), []);
  const branding = usePublicBranding(slug);
  const brand = branding.data?.branding;

  useEffect(() => {
    applyBrand(brand ?? null);
  }, [brand]);

  const enter = () => {
    qc.clear();
    router.replace("/leads");
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await signInWithEmail(email);
    setBusy(false);
    if (r.kind === "signed_in") enter();
    else if (r.kind === "link_sent") setSent(true);
    else setError(r.message);
  }

  const demoUsers = demoUsersFor(slug);

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center gap-3">
          {brand?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logo_url} alt={brand.display_name} className="h-10 w-auto" />
          ) : brand?.logo_on_dark_url ? (
            <span className="rounded-[9px] bg-[#0b0b0b] px-3 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={brand.logo_on_dark_url} alt={brand.display_name} className="h-7 w-auto" />
            </span>
          ) : (
            <span aria-hidden className="flex size-10 items-center justify-center rounded-[9px] bg-brand text-lg font-semibold text-brand-ink">
              {(brand?.display_name ?? "C").slice(0, 1)}
            </span>
          )}
          <div>
            <p className="text-section font-semibold">{brand?.display_name ?? "CRM inmobiliario"}</p>
            <p className="text-small text-muted">Clientes, leads y catálogo</p>
          </div>
        </div>

        <div className="rounded-card border border-border bg-surface p-5">
          {sent ? (
            <div className="space-y-2">
              <h1 className="text-section font-semibold">Revisá tu correo</h1>
              <p className="text-muted">
                Te mandamos un link a <strong className="text-text">{email}</strong> para ingresar. Vence en 1 hora.
              </p>
              <Button variant="ghost" onClick={() => setSent(false)}>
                Usar otro email
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <h1 className="text-section font-semibold">Ingresar</h1>
              <Field label="Email" hint="Te mandamos un link para entrar, sin contraseña.">
                <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@inmobiliaria.com" />
              </Field>
              {error && <ErrorBox>{error}</ErrorBox>}
              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                {busy ? "Enviando…" : "Enviarme el link"}
              </Button>
            </form>
          )}
        </div>

        {DEMO_AUTH && demoUsers.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-small text-muted">Modo demo: entrar como</p>
            <ul className="space-y-1.5">
              {demoUsers.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => {
                      signInAsDemoUser(u.id);
                      enter();
                    }}
                    className={cn("flex w-full items-center justify-between rounded-control border border-border bg-surface px-3 py-2 text-left hover:bg-raised")}
                  >
                    <span>
                      <span className="font-medium">{u.name}</span>
                      <span className="block text-small text-muted">{u.email}</span>
                    </span>
                    <span className="text-small text-muted">{ROLE[u.role]}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!slug && <p className="mt-2 text-small text-faint">Tip: con ?org=solari o ?org=rioclaro se ve la marca de cada inmobiliaria.</p>}
          </div>
        )}
      </div>
    </main>
  );
}
