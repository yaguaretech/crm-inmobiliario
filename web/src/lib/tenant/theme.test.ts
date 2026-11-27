import { describe, expect, it } from "vitest";

import { brandVars } from "./theme";

describe("brandVars", () => {
  it("usa los colores de la organización", () => {
    expect(brandVars({ primary: "#1E4A6B", primary_ink: "#FFFFFF", accent: "#C9A227" })).toEqual({
      "--brand": "#1E4A6B",
      "--brand-ink": "#FFFFFF",
      "--brand-accent": "#C9A227",
    });
  });

  it("corrige un texto sin contraste y sin acento usa el primario", () => {
    const v = brandVars({ primary: "#F5E663", primary_ink: "#FFFFFF", accent: null });
    expect(v["--brand-ink"]).toBe("#111111");
    expect(v["--brand-accent"]).toBe("#F5E663");
  });

  it("ignora colores inválidos", () => {
    expect(brandVars({ primary: "azul", primary_ink: "#fff", accent: null })).toEqual({});
  });
});
