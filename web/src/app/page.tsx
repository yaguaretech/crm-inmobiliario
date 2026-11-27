"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Spinner } from "@/components/ui";
import { getAccessToken } from "@/lib/auth/session";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace(getAccessToken() ? "/leads" : `/ingresar${window.location.search}`);
  }, [router]);
  return <Spinner />;
}
