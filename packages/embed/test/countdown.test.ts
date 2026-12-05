import { describe, expect, it } from "vitest";
import { formatRemaining } from "../src/countdown";

describe("formatRemaining", () => {
  it("formats days, hours, minutes and seconds", () => {
    expect(formatRemaining(((12 * 24 + 4) * 3600 + 5 * 60 + 9) * 1000)).toBe("12d 04h 05m 09s");
    expect(formatRemaining((3600 + 1) * 1000 + 999)).toBe("01h 00m 01s");
  });

  it("never goes negative", () => {
    expect(formatRemaining(-5000)).toBe("00h 00m 00s");
  });
});
