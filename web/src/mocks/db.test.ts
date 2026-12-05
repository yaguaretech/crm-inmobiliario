import { describe, expect, it } from "vitest";

import { normalizePhone, phoneFragment } from "./db";

// Same cases as the phone normalization tests of supabase/tests/rls_test.sql (app.normalize_phone).
describe("normalizePhone", () => {
  it("Paraguay: the local and the international forms are one number", () => {
    for (const p of ["0982 000 222", "982 000 222", "595982000222", "+595 982 000 222", "00595 982 000 222", "(0982) 000-222", "+595 0982 000 222", "+595 (0)982 000 222", "595 0982 000 222", "00595 0982 000 222"])
      expect(normalizePhone(p, "595")).toBe("595982000222");
    expect(normalizePhone("021 600 100", "595")).toBe("59521600100");
  });

  it("keeps a foreign number with + and the digits in other countries or without one", () => {
    expect(normalizePhone("+54 9 376 400 0001", "595")).toBe("5493764000001");
    expect(normalizePhone("0376 15 400 0001", "54")).toBe("0376154000001");
    expect(normalizePhone("0982 000 222", null)).toBe("0982000222");
    expect(normalizePhone("+595 0982 000 222", "54")).toBe("5950982000222"); // the 0 after the code is dropped only for the agency's own country
  });
});

describe("phoneFragment", () => {
  it("drops leading zeros, and only zeros mean no phone search", () => {
    expect(phoneFragment("0982 000")).toBe("982000");
    expect(phoneFragment("000 222")).toBe("222");
    expect(phoneFragment("0")).toBe("");
  });
});
