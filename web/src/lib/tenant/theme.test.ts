import { describe, expect, it } from "vitest";

import { brandVars } from "./theme";

describe("brandVars", () => {
  it("usa los colores de la organización", () => {
    expect(brandVars({ primary: "#1E4A6B", primary_ink: "#FFFFFF", accent: "#C9A227" })).toEqual({
      "--brand": "#1E4A6B",
      "--brand-ink": "#FFFFFF",
      "--brand-accent": "#C9A227",
      "--brand-text": "#1E4A6B",
    });
  });

  it("corrige un texto sin contraste y sin acento usa el primario", () => {
    const v = brandVars({ primary: "#F5E663", primary_ink: "#FFFFFF", accent: null });
    expect(v["--brand-ink"]).toBe("#111111");
    expect(v["--brand-accent"]).toBe("#F5E663");
    expect(v["--brand-text"]).toBe("#1b1c1a");
  });

  it("Solari: amarillo con texto negro y textos de marca en el gris del acento", () => {
    const v = brandVars({ primary: "#FFD500", primary_ink: "#000000", accent: "#333333" });
    expect(v["--brand-ink"]).toBe("#000000");
    expect(v["--brand-text"]).toBe("#333333");
  });

  it("ignora colores inválidos", () => {
    expect(brandVars({ primary: "azul", primary_ink: "#fff", accent: null })).toEqual({});
  });
});
