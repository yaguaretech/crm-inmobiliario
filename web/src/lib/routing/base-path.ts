/** Base path the app is served under ("" normally, "/crm-inmobiliario" on GitHub Pages). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefixes a public file path (e.g. "/mock-storage/…") with the base path. */
export const asset = (path: string) => (path.startsWith("/") && BASE_PATH && !path.startsWith(BASE_PATH + "/") ? BASE_PATH + path : path);
