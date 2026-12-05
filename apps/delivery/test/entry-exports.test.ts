import { describe, expect, it } from "vitest";
import * as entry from "../src/index";

describe("Worker entry module", () => {
  // workerd treats every named export of the main module as an entry point and
  // refuses to start if one is not a handler (for example an exported number).
  it("exports only the fetch handler and handle()", () => {
    expect(Object.keys(entry).sort()).toEqual(["default", "handle"]);
    expect(typeof entry.default.fetch).toBe("function");
  });
});
