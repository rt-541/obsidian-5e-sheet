// @vitest-environment jsdom
import { parseNote, writeInto, type Character, type Npc } from "../../src/core/character";
import { seeded } from "../../src/core/dice";
import { SheetController, type SheetHost } from "../../src/ui/controller";
import { DESKTOP, MOBILE, TABLET } from "../../src/ui/layouts";
import { mountSheet } from "../../src/ui/sheet";
import { mechanicsRegistry, tester } from "../fixtures/mechanics";

function setup(layout: "desktop" | "tablet" | "mobile", extra: object = {}) {
  const saved: (Character | Npc)[] = [], notices: string[] = [];
  const host: SheetHost = { registry: mechanicsRegistry(), ruleDefaults: {}, save: v => saved.push(structuredClone(v)), notify: m => notices.push(m), log: [], rng: seeded(5) };
  const p = parseNote({ ...tester, ...extra }); if (p.kind === "none") throw new Error("not a sheet");
  const ctl = new SheetController(host, p), root = document.createElement("div");
  document.body.append(root); mountSheet(root, ctl, layout);
  const q = (sel: string) => root.querySelector(sel) as HTMLElement;
  return { ctl, root, saved, notices, q, last: () => saved[saved.length - 1] as Character };
}
const card = (s: ReturnType<typeof setup>) => s.q('[data-feature="downtime"]');
const type = (el: HTMLElement, v: string) => { (el as HTMLInputElement).value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };

const TRACKED = { downtime: [
  { name: "Hexcraft", spent: 6 },
  { name: "Mithril integration", spent: 48, target: 125, unit: "hours", log: ["Day 1: stripped the plates"] },
] };

describe("downtime card", () => {
  it("sits at the end of the desktop and tablet fight columns, and on the phone's More tab", () => {
    expect(DESKTOP.tabs.find(t => t.id === "main")!.columns[2].at(-1)).toBe("downtime");
    expect(TABLET.tabs.find(t => t.id === "main")!.columns[1].at(-1)).toBe("downtime");
    expect(MOBILE.tabs.find(t => t.id === "more")!.columns[0]).toContain("downtime");
  });

  it("shows each activity's progress, ??? while the target is unknown, and the log", () => {
    const s = setup("desktop", TRACKED);
    const text = card(s).textContent!;
    expect(text).toContain("Hexcraft"); expect(text).toContain("6 / ??? hours");
    expect(text).toContain("Mithril integration"); expect(text).toContain("48 / 125 hours");
    expect(text).toContain("Day 1: stripped the plates");
    expect(s.ctl.errors).toEqual([]);
  });

  it("hides itself when nothing is tracked, except in Edit mode", () => {
    const s = setup("desktop");
    expect(card(s).hidden).toBe(true);
    s.ctl.setEditing(true);
    expect(card(s).hidden).toBe(false);
    expect(s.q('[data-act="downtime-add"]')).toBeTruthy();
  });

  it("logs an amount of work and keeps the session line", () => {
    const s = setup("desktop", TRACKED);
    type(s.q('[data-keep="downtime-amt-1"]'), "8");
    type(s.q('[data-keep="downtime-note-1"]'), "Day 2: channel work");
    s.q('[data-act="downtime-log-1"]').click();
    expect(s.last().downtime[1].spent).toBe(56);
    expect(s.last().downtime[1].log).toEqual(["Day 1: stripped the plates", "Day 2: channel work"]);
  });

  it("says so when logged work reaches the target, and undoes with a negative amount", () => {
    const s = setup("desktop", TRACKED);
    type(s.q('[data-keep="downtime-amt-1"]'), "77");
    s.q('[data-act="downtime-log-1"]').click();
    expect(s.last().downtime[1].spent).toBe(125);
    expect(s.notices.some(n => n.includes("reached its target"))).toBe(true);
    type(s.q('[data-keep="downtime-amt-1"]'), "-5");
    s.q('[data-act="downtime-log-1"]').click();
    expect(s.last().downtime[1].spent).toBe(120);
  });

  it("finishes an activity and opens it again", () => {
    const s = setup("tablet", TRACKED);
    s.q('[data-act="downtime-done-0"]').click();
    expect(s.last().downtime[0].done).toBe(true);
    expect(card(s).textContent).toContain("Done");
    expect(s.q('[data-keep="downtime-amt-0"]')).toBeNull();   // no logging on a finished activity
    s.q('[data-act="downtime-done-0"]').click();
    expect(s.last().downtime[0].done).toBeUndefined();
  });

  it("Edit mode adds an activity with an optional target and unit, and removes one", () => {
    for (const layout of ["desktop", "tablet", "mobile"] as const) {
      const s = setup(layout, TRACKED);
      s.ctl.setEditing(true);
      type(s.q('[data-keep="downtime-add-name"]'), "Spider training");
      type(s.q('[data-keep="downtime-add-unit"]'), "spiders");
      s.q('[data-act="downtime-add"]').click();
      expect(s.last().downtime.at(-1)).toEqual({ name: "Spider training", spent: 0, unit: "spiders" });
      type(s.q('[data-keep="downtime-add-name"]'), "City war prep");
      type(s.q('[data-keep="downtime-add-target"]'), "80");
      type(s.q('[data-keep="downtime-add-unit"]'), "");
      s.q('[data-act="downtime-add"]').click();
      expect(s.last().downtime.at(-1)).toEqual({ name: "City war prep", spent: 0, target: 80 });
      s.q('[data-act="downtime-remove-0"]').click();
      expect(s.last().downtime.map(d => d.name)).not.toContain("Hexcraft");
    }
  });

  it("the note keeps downtime and drops it again when empty", () => {
    const p = parseNote({ ...tester, ...TRACKED });
    if (p.kind !== "character") throw new Error("not a character");
    const fm: Record<string, unknown> = { type: "5e-character", name: p.value.name };
    writeInto(fm, p.value);
    expect((fm.downtime as unknown[]).length).toBe(2);
    const bare = parseNote({ ...tester });
    if (bare.kind !== "character") throw new Error("not a character");
    const fm2: Record<string, unknown> = { type: "5e-character", name: bare.value.name };
    writeInto(fm2, bare.value);
    expect(fm2.downtime).toBeUndefined();
  });

  it("reads bad entries with an error instead of losing the note", () => {
    const p = parseNote({ ...tester, downtime: [{ spent: 4 }, { name: "Hexcraft", spent: 6 }] });
    if (p.kind !== "character") throw new Error("not a character");
    expect(p.errors.some(e => e.includes("downtime[0]"))).toBe(true);
    expect(p.value.downtime).toEqual([{ name: "Hexcraft", spent: 6 }]);
  });
});
