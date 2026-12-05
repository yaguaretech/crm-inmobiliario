import { setupServer } from "msw/node";

import { demoToken } from "@/lib/auth/session";
import { handlers } from "@/mocks/handlers";

/** The same mock API the app runs in the browser, served to Node for the unit tests. */
export const server = setupServer(...handlers);

const BASE = "http://localhost/api/v1";

/** Calls the API as a user (the token carries the organization and role, like the Supabase JWT). */
export async function call<T = unknown>(userId: string | null, method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  return callWithToken<T>(userId ? demoToken(userId) : null, method, path, body);
}

/** An unsigned JWT with these claims, shaped like a Supabase access token. */
export const fakeJwt = (claims: Record<string, unknown>) => {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.signature`;
};

export async function callWithToken<T = unknown>(token: string | null, method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, data: (text ? JSON.parse(text) : null) as T };
}
