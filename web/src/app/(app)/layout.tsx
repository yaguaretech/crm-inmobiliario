"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { AppShell } from "@/components/shell/app-shell";
import { ErrorBox, Spinner } from "@/components/ui";
import { errorText, isStatus, useMe } from "@/lib/api/queries";
import { clearAccessToken, getAccessToken } from "@/lib/auth/session";
import { applyBrand } from "@/lib/tenant/theme";

/** Signed-in area: needs a session; the organization and its brand come from /me. */
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [hasToken, setHasToken] = useState<boolean | null>(null);

  useEffect(() => {
    const t = !!getAccessToken();
    setHasToken(t);
    if (!t) router.replace("/ingresar");
  }, [router]);

  const me = useMe(hasToken === true);

  useEffect(() => {
    if (me.error && isStatus(me.error, 401)) {
      clearAccessToken();
      router.replace("/ingresar");
    }
  }, [me.error, router]);

  useEffect(() => {
    if (me.data) applyBrand(me.data.organization.branding);
  }, [me.data]);

  if (me.error && !isStatus(me.error, 401))
    return (
      <div className="p-6">
        <ErrorBox>{errorText(me.error)}</ErrorBox>
      </div>
    );
  if (!me.data) return <Spinner />;
  return <AppShell me={me.data}>{children}</AppShell>;
}
