import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

import { resetDb } from "@/mocks/db";

import { server } from "./server";

// The mock DB lives in localStorage in the browser; Node has none, so use an in-memory one.
class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}
Object.defineProperty(globalThis, "localStorage", { value: new MemoryStorage(), configurable: true });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  localStorage.clear();
  resetDb();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
