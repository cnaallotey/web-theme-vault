import { describe, expect, it } from "vitest";
import { checkTheme } from "../src/index";

/** The banner, countdown and effect options visitors see. */

const base = () => ({
  banner: { text: "Sale on", position: "top", background: "#14532d", color: "#ffffff" },
  countdown: { target: "2026-12-25T00:00:00Z", label: "Ends in" },
  particles: { kind: "snow", density: "medium" },
});
const check = (patch: (t: any) => void) => {
  const t: any = base();
  patch(t);
  return checkTheme(t);
};
const errors = (r: ReturnType<typeof checkTheme>) => (r.ok ? [] : r.errors);

describe("banner options", () => {
  it("accepts every option at once and keeps them", () => {
    const r = check((t) =>
      Object.assign(t.banner, { messages: ["Free shipping", "Ends Sunday"], size: "large", align: "left", background2: "#166534", borderColor: "#facc15", scrolls: true }),
    );
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.banner).toMatchObject({ messages: ["Free shipping", "Ends Sunday"], size: "large", align: "left", background2: "#166534", borderColor: "#facc15", scrolls: true });
  });

  it("allows at most two extra messages, each plain text", () => {
    expect(errors(check((t) => (t.banner.messages = ["a", "b", "c"])))).toEqual([expect.stringContaining("banner.messages")]);
    expect(errors(check((t) => (t.banner.messages = [""])))).toEqual([expect.stringContaining("banner.messages")]);
    expect(errors(check((t) => (t.banner.messages = []))).length).toBe(1);
    expect(errors(check((t) => (t.banner.messages = ["line\nbreak"]))).length).toBe(1);
    expect(errors(check((t) => (t.banner.messages = "Free shipping"))).length).toBe(1);
  });

  it("only takes colours as hex, so nothing else can reach the gradient", () => {
    expect(errors(check((t) => (t.banner.background2 = "red);background:url(https://evil.example)")))).toEqual([expect.stringContaining("banner.background2")]);
    expect(errors(check((t) => (t.banner.borderColor = "url(x)")))).toEqual([expect.stringContaining("banner.borderColor")]);
  });

  it("rejects sizes and alignments it does not know", () => {
    expect(errors(check((t) => (t.banner.size = "huge")))).toEqual([expect.stringContaining("banner.size")]);
    expect(errors(check((t) => (t.banner.align = "right")))).toEqual([expect.stringContaining("banner.align")]);
  });

  it("lets only a top banner scroll away", () => {
    expect(errors(check((t) => Object.assign(t.banner, { position: "bottom", scrolls: true })))).toEqual([expect.stringContaining("only a top banner")]);
    expect(errors(check((t) => (t.banner.scrolls = "yes")))).toEqual([expect.stringContaining("banner.scrolls")]);
  });
});

describe("countdown options", () => {
  it("accepts a style, units and what happens at zero", () => {
    const r = check((t) => Object.assign(t.countdown, { style: "boxes", units: "minutes", end: "text", endText: "The sale has ended" }));
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.countdown).toEqual({ target: "2026-12-25T00:00:00Z", label: "Ends in", style: "boxes", units: "minutes", end: "text", endText: "The sale has ended" });
  });

  it("needs text to show at zero when told to show text", () => {
    expect(errors(check((t) => (t.countdown.end = "text")))).toEqual([expect.stringContaining("countdown.endText")]);
  });

  it("rejects unknown values", () => {
    expect(errors(check((t) => (t.countdown.style = "flip")))).toEqual([expect.stringContaining("countdown.style")]);
    expect(errors(check((t) => (t.countdown.units = "weeks")))).toEqual([expect.stringContaining("countdown.units")]);
    expect(errors(check((t) => (t.countdown.end = "explode")))).toEqual([expect.stringContaining("countdown.end")]);
    expect(errors(check((t) => Object.assign(t.countdown, { end: "text", endText: "x".repeat(61) })))).toEqual([expect.stringContaining("countdown.endText")]);
  });
});

describe("effect options", () => {
  it("accepts size, speed, wind, opacity, colours and area", () => {
    const r = check((t) => Object.assign(t.particles, { colors: ["#ffffff", "#bfdbfe", "#facc15"], size: "large", speed: "slow", wind: "left", opacity: 60, area: "top" }));
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.particles).toEqual({ kind: "snow", density: "medium", colors: ["#ffffff", "#bfdbfe", "#facc15"], size: "large", speed: "slow", wind: "left", opacity: 60, area: "top" });
  });

  it("allows one to three hex colours", () => {
    expect(errors(check((t) => (t.particles.colors = ["#fff", "#000", "#111", "#222"])))).toEqual([expect.stringContaining("particles.colors")]);
    expect(errors(check((t) => (t.particles.colors = ["white"])))).toEqual([expect.stringContaining("particles.colors")]);
    expect(errors(check((t) => (t.particles.colors = [])))).toEqual([expect.stringContaining("particles.colors")]);
  });

  it("keeps opacity a whole number from 20 to 100", () => {
    for (const bad of [10, 101, 55.5, "60"]) expect(errors(check((t) => (t.particles.opacity = bad)))).toEqual([expect.stringContaining("particles.opacity")]);
    expect(errors(check((t) => (t.particles.opacity = 20)))).toEqual([]);
  });

  it("rejects unknown speeds, winds and areas", () => {
    expect(errors(check((t) => (t.particles.speed = "warp")))).toEqual([expect.stringContaining("particles.speed")]);
    expect(errors(check((t) => (t.particles.wind = "up")))).toEqual([expect.stringContaining("particles.wind")]);
    expect(errors(check((t) => (t.particles.area = "footer")))).toEqual([expect.stringContaining("particles.area")]);
  });

  it("can fall inside the banner only when there is a banner", () => {
    expect(errors(check((t) => (t.particles.area = "banner")))).toEqual([]);
    const r = check((t) => {
      t.particles.area = "banner";
      delete t.banner;
      delete t.countdown;
    });
    expect(errors(r)).toEqual([expect.stringContaining("particles.area")]);
  });
});

it("still accepts a theme written before these options existed", () => {
  expect(errors(checkTheme(base()))).toEqual([]);
});
