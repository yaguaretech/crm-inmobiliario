import { describe, expect, it } from "vitest";

import { resolveSlug, slugFromHost } from "./slug";

describe("slugFromHost", () => {
  it("toma el subdominio de la organización", () => {
    expect(slugFromHost("solari.yaguaretech.net")).toBe("solari");
    expect(slugFromHost("rioclaro.yaguaretech.net:443")).toBe("rioclaro");
  });

  it("ignora el dominio raíz, subdominios reservados y otros dominios", () => {
    expect(slugFromHost("yaguaretech.net")).toBeNull();
    expect(slugFromHost("www.yaguaretech.net")).toBeNull();
    expect(slugFromHost("a.b.yaguaretech.net")).toBeNull();
    expect(slugFromHost("localhost:3000")).toBeNull();
    expect(slugFromHost("main.d123.amplifyapp.com")).toBeNull();
  });

  it("en local se elige con ?org=", () => {
    expect(resolveSlug("localhost:3000", "?org=solari")).toBe("solari");
    expect(resolveSlug("localhost:3000", "")).toBeNull();
  });
});
