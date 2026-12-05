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

/** Phone normalized for duplicate detection: E.164 digits with the agency's country, the same rule as
 *  app.normalize_phone in the database. Only Paraguay (595) drops the trunk 0 and adds the code;
 *  other countries and agencies without one keep the digits. "+…" and "00…" are international. */
export function normalizePhone(phone: string, country: string | null): string {
  const raw = phone.trim();
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    // already international
  } else if (d.startsWith("00")) {
    d = d.slice(2);
  } else if (country === "595") {
    if (!(d.startsWith("595") && d.length >= 11)) return `595${d.replace(/^0+/, "")}`;
  } else {
    return d;
  }
  // International. People often keep the local 0 after the code ("+595 0981…").
  if (country === "595" && d.startsWith("5950")) return `595${d.slice(3).replace(/^0+/, "")}`;
  return d;
}

/** Digits of a free-text search, for a substring match on the normalized phone (leading zeros dropped,
 *  as in the API). Empty: no phone match. */
export const phoneFragment = (q: string) => q.replace(/\D/g, "").replace(/^0+/, "");

export const digitCount = (p: string) => p.replace(/\D/g, "").length;
