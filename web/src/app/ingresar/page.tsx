"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Avatar, Button, ErrorBox, Field, Input } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { usePublicBranding } from "@/lib/api/queries";
import {
  DEMO_AUTH,
  demoUsersFor,
  signInAsDemoUser,
  signInWithEmail,
} from "@/lib/auth";
import { PlatDrawing } from "@/components/brand/plat-drawing";
import { cn } from "@/lib/format";
import { resolveSlug } from "@/lib/tenant/slug";
import { DEFAULT_TITLE, applyBrand } from "@/lib/tenant/theme";

const ROLE: Record<string, string> = { admin: "Admin", agent: "Asesor" };

export default function SignInPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [slug, setSlug] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => setSlug(resolveSlug(window.location.host, window.location.search)),
    [],
  );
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

  const name = brand?.display_name ?? DEFAULT_TITLE;
  const logo = (onBrand = false) =>
    brand?.logo_url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={brand.logo_url} alt={name} className="h-10 w-auto" />
    ) : brand?.logo_on_dark_url ? (
      <span className="rounded-[9px] bg-[#0b0b0b] px-3 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={brand.logo_on_dark_url} alt={name} className="h-7 w-auto" />
      </span>
    ) : (
      <span
        aria-hidden
        className={cn(
          "flex size-10 items-center justify-center rounded-[9px] text-lg font-semibold",
          onBrand ? "bg-brand-ink text-brand" : "bg-brand text-brand-ink",
        )}
      >
        {name.slice(0, 1)}
      </span>
    );

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,1fr)]">
      {/* Brand field: the organization's color, with its plan drawing itself. */}
      <section className="relative hidden overflow-hidden bg-brand text-brand-ink lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="anim-rise relative z-10 flex items-center gap-3">
          {logo(true)}
          {!brand?.logo_url && !brand?.logo_on_dark_url && (
            <span className="text-section font-semibold">{name}</span>
          )}
        </div>
        <PlatDrawing
          key={slug ?? "none"}
          className="pointer-events-none absolute -right-20 top-[12%] h-[58%] w-auto opacity-90"
        />
        <div className="relative z-10 max-w-[440px] space-y-3">
          <h2
            className="anim-rise text-[44px] font-semibold leading-[1.02] tracking-[-0.03em]"
            style={{ ["--i" as string]: 2 }}
          >
            Cada consulta,
            <br />
            con su asesor.
          </h2>
          <p
            className="anim-rise max-w-[36ch] text-[16px] leading-relaxed opacity-80"
            style={{ ["--i" as string]: 4 }}
          >
            Leads, clientes y catálogo de {name} en un mismo lugar, con el
            seguimiento de cada uno.
          </p>
        </div>
      </section>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[380px]">
          <div className="anim-rise mb-6 flex items-center gap-3 lg:hidden">
            {logo()}
            <div>
              <p className="text-section font-semibold">{name}</p>
              <p className="text-small text-muted">
                Clientes, leads y catálogo
              </p>
            </div>
          </div>

          <div
            className="anim-rise rounded-card border border-border bg-surface p-5"
            style={{ ["--i" as string]: 1 }}
          >
            {sent ? (
              <div key="sent" className="anim-fade space-y-2">
                <h1 className="text-section font-semibold">Revisá tu correo</h1>
                <p className="text-muted">
                  Te mandamos un link a{" "}
                  <strong className="text-text">{email}</strong> para ingresar.
                  Vence en 1 hora.
                </p>
                <Button variant="ghost" onClick={() => setSent(false)}>
                  Usar otro email
                </Button>
              </div>
            ) : (
              <form key="form" onSubmit={submit} className="space-y-4">
                <h1 className="text-title font-semibold tracking-[-0.01em]">
                  Ingresar{brand ? ` a ${name}` : ""}
                </h1>
                <Field
                  label="Email"
                  hint="Te mandamos un link para entrar, sin contraseña."
                >
                  <Input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@inmobiliaria.com"
                  />
                </Field>
                {error && <ErrorBox>{error}</ErrorBox>}
                <Button
                  type="submit"
                  variant="primary"
                  className="press w-full"
                  disabled={busy}
                >
                  {busy ? "Enviando…" : "Enviarme el link"}
                </Button>
              </form>
            )}
          </div>

          {DEMO_AUTH && demoUsers.length > 0 && (
            <div className="mt-5">
              <p className="anim-fade mb-2 text-small text-muted">
                Modo demo: entrar como
              </p>
              <ul className="space-y-1.5">
                {demoUsers.map((u, i) => (
                  <li
                    key={u.id}
                    className="anim-rise"
                    style={{ ["--i" as string]: i + 3 }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        signInAsDemoUser(u.id);
                        enter();
                      }}
                      className={cn(
                        "lift group flex w-full items-center justify-between gap-3 rounded-control border border-border bg-surface px-3 py-2 text-left hover:border-control",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={u.name} size={30} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {u.name}
                          </span>
                          <span className="block truncate text-small text-muted">
                            {u.email}
                          </span>
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 text-small text-muted">
                        {ROLE[u.role]}
                        <Icon
                          name="arrow"
                          size={14}
                          className="-translate-x-1 opacity-0 transition-[opacity,transform] duration-200 ease-[var(--ease-out)] group-hover:translate-x-0 group-hover:opacity-100"
                        />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!slug && (
                <p className="mt-2 text-small text-faint">
                  Tip: con ?org=solari o ?org=rioclaro se ve la marca de cada
                  inmobiliaria.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
