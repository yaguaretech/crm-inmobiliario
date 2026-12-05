import createClient, { type Middleware } from "openapi-fetch";

import { getAccessToken } from "@/lib/auth/session";

import type { paths } from "./schema";

/**
 * Typed client for the API (docs/api/openapi-v1.yaml).
 * Without NEXT_PUBLIC_API_URL, requests go to /api/v1 and the MSW mocks answer them.
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const auth: Middleware = {
  async onRequest({ request }) {
    const token = await getAccessToken();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },
};

export const api = createClient<paths>({ baseUrl: API_BASE });
api.use(auth);
