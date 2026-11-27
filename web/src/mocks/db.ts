import { createSeed, DB_VERSION, type MockDb } from "./seed";

/** In-browser mock database, kept in localStorage so changes survive a reload. */
const STORAGE_KEY = "crm-mock-db";

let state: MockDb | null = null;

function load(): MockDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb;
      if (parsed.version === DB_VERSION) return parsed;
    }
  } catch {
    // Private mode or corrupted data: start from the seed.
  }
  return createSeed();
}

export function db(): MockDb {
  if (!state) {
    state = load();
    save();
  }
  return state;
}

export function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable: the demo keeps working in memory.
  }
}

export function resetDb() {
  state = createSeed();
  save();
}

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
export const nowIso = () => new Date().toISOString();

/** Phone normalized for duplicate detection: digits only. */
export const normalizePhone = (p: string) => p.replace(/\D/g, "");
