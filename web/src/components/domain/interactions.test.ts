import { describe, expect, it } from "vitest";

import { agentName } from "./interactions";

describe("agentName", () => {
  it("names the agent stored in a reassignment, or says unassigned", () => {
    expect(agentName({ id: "usr-1", name: "Ana Sosa" })).toBe("Ana Sosa");
    expect(agentName(null)).toBe("sin asignar");
    expect(agentName(undefined)).toBe("sin asignar");
    expect(agentName({ id: "usr-1", name: null })).toBe("un asesor que ya no está"); // their user was deleted
    expect(agentName({ id: "usr-1" })).toBe("un asesor que ya no está"); // malformed details never break the timeline
    expect(agentName("usr-1")).toBe("sin asignar");
  });
});
