"use client";

import * as M from "@radix-ui/react-dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Avatar } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import type { Me } from "@/lib/api/types";
import { DEMO_AUTH, signOut } from "@/lib/auth";
import { cn } from "@/lib/format";

import { LATER_NAV, navFor, type NavItem } from "./nav";

const ROLE: Record<string, string> = { admin: "Admin", agent: "Asesor" };

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-control px-2.5 text-[13.5px]",
        active ? "bg-brand-soft font-medium text-brand" : "text-muted hover:bg-active hover:text-text",
      )}
    >
      <Icon name={item.icon} />
      {item.label}
    </Link>
  );
}

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const nav = navFor(me.modules.map((m) => m.key));
  const brand = me.organization.branding;

  useEffect(() => setOpen(false), [pathname]);

  const logout = () => {
    signOut();
    qc.clear();
    router.replace(`/ingresar?org=${me.organization.slug}`);
  };

  const sidebar = (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className="flex items-center gap-2.5 px-1.5 pt-1">
        {brand.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logo_url} alt="" className="h-8 w-auto" />
        ) : (
          <span aria-hidden className="flex size-8 items-center justify-center rounded-[8px] bg-brand font-semibold text-brand-ink">
            {brand.display_name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold">{brand.display_name}</p>
          <p className="truncate text-small text-muted">{me.organization.name}</p>
        </div>
      </div>

      <nav aria-label="Principal" className="flex flex-col gap-0.5">
        {nav.core.map((item) => (
          <NavLink key={item.href} item={item} active={item.match.test(pathname)} onNavigate={() => setOpen(false)} />
        ))}
      </nav>

      {nav.modules.length > 0 && (
        <div>
          <p className="mb-1 px-2.5 text-[11.5px] font-medium uppercase tracking-wide text-faint">Módulos</p>
          <nav aria-label="Módulos" className="flex flex-col gap-0.5">
            {nav.modules.map((item) => (
              <NavLink key={item.href} item={item} active={item.match.test(pathname)} onNavigate={() => setOpen(false)} />
            ))}
          </nav>
        </div>
      )}

      <div>
        <p className="mb-1 px-2.5 text-[11.5px] font-medium uppercase tracking-wide text-faint">Próximamente</p>
        {LATER_NAV.map((n) => (
          <div key={n.label} className="flex h-9 items-center gap-2.5 px-2.5 text-[13.5px] text-faint" title={n.when}>
            <Icon name={n.icon} />
            {n.label}
            <span className="ml-auto text-[11px]">{n.when}</span>
          </div>
        ))}
      </div>

      <div className="mt-auto">
        <M.Root>
          <M.Trigger className="flex w-full items-center gap-2.5 rounded-control p-1.5 text-left hover:bg-active">
            <Avatar name={me.user.name} />
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-medium">{me.user.name}</span>
              <span className="block truncate text-small text-muted">{ROLE[me.user.role]}</span>
            </span>
          </M.Trigger>
          <M.Portal>
            <M.Content side="top" align="start" sideOffset={6} className="z-50 min-w-[200px] rounded-control border border-border bg-surface p-1 shadow-lg">
              <div className="px-2 py-1.5 text-small text-muted">{me.user.email}</div>
              <M.Item onSelect={logout} className="flex cursor-pointer items-center gap-2 rounded-[5px] px-2 py-1.5 text-[13.5px] outline-none data-[highlighted]:bg-active">
                <Icon name="logout" /> {DEMO_AUTH ? "Salir (cambiar de usuario)" : "Salir"}
              </M.Item>
            </M.Content>
          </M.Portal>
        </M.Root>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh md:pl-[var(--sidebar-width)]">
      <aside className="fixed inset-y-0 left-0 hidden w-[var(--sidebar-width)] border-r border-border bg-raised md:block">{sidebar}</aside>

      <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-raised px-3 md:hidden">
        <button type="button" aria-label="Abrir menú" onClick={() => setOpen(true)} className="rounded-control p-1.5 hover:bg-active">
          <Icon name="menu" size={20} />
        </button>
        <span className="font-semibold">{brand.display_name}</span>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal aria-label="Menú">
          <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[min(280px,85vw)] bg-raised shadow-xl">{sidebar}</aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1280px] px-4 py-5 md:px-7 md:py-7">{children}</main>
    </div>
  );
}
