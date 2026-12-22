import type { SheetController } from "./controller";
import { h } from "./h";
import { card } from "./widgets";

/**
 * The Downtime card: training, crafting and other long work between adventures, tracked by hand.
 * Each activity counts up toward an optional target ("???" while unknown) in its own unit (hours unless said
 * otherwise), and keeps a log of work sessions. Logging work and finishing are play-time acts; starting a new
 * activity and removing one are Edit mode, like the other hand-added lists.
 */
export function downtimeFeature(ctl: SheetController): HTMLElement {
  const c = ctl.character!;
  const rows = c.downtime.map((d, index) => {
    const unit = d.unit ?? "hours";
    const pct = d.target ? Math.min(100, Math.round(100 * d.spent / d.target)) : 0;
    const head = h("div", { cls: "fe-kv fe-downtime-head" },
      h("span", { cls: "fe-grow", text: d.name }),
      d.done ? h("span", { cls: "fe-chip fe-downtime-done-chip", text: "Done" }) : null,
      h("span", { cls: "fe-muted", text: `${d.spent} / ${d.target ?? "???"} ${unit}` }),
      h("button", { cls: "fe-btn", text: d.done ? "Reopen" : "Finish", data: { act: `downtime-done-${index}` },
        attrs: { "aria-label": `${d.done ? "Reopen" : "Finish"} ${d.name}` },
        on: { click: () => ctl.dispatch({ type: "downtimeDone", index, on: !d.done }) } }),
      ctl.editing
        ? h("button", { cls: "fe-chip-x", text: "x", data: { act: `downtime-remove-${index}` }, attrs: { "aria-label": `Remove ${d.name}` },
            on: { click: () => ctl.dispatch({ type: "downtimeRemove", index }) } })
        : null);
    const bar = d.target
      ? h("span", { cls: "fe-bar fe-bar-wide", title: `${d.spent} / ${d.target} ${unit}` }, h("span", { cls: "fe-bar-fill", attrs: { style: `width:${pct}%` } }))
      : null;
    const log = d.log?.length ? h("div", { cls: "fe-downtime-log" }, ...d.log.map(line => h("div", { cls: "fe-faint", text: line }))) : null;
    let work: HTMLElement | null = null;
    if (!d.done) {
      const amount = h("input", { cls: "fe-bar-amt", data: { keep: `downtime-amt-${index}` }, attrs: { type: "number", value: "1", "aria-label": `${unit} to log on ${d.name}` } }) as HTMLInputElement;
      const note = h("input", { cls: "fe-search fe-grow", data: { keep: `downtime-note-${index}` }, attrs: { type: "text", placeholder: "What was done (optional)", "aria-label": `Log line for ${d.name}` },
        on: { keydown: (e: KeyboardEvent) => { if (e.key === "Enter") go(); } } }) as HTMLInputElement;
      const go = () => { const n = Math.trunc(+amount.value || 0); ctl.dispatch({ type: "downtimeLog", index, amount: n, ...(note.value.trim() ? { note: note.value } : {}) }); };
      work = h("div", { cls: "fe-kv fe-downtime-work" }, amount, note, h("button", { cls: "fe-btn", text: "Log", data: { act: `downtime-log-${index}` }, on: { click: go } }));
    }
    return h("div", { cls: "fe-downtime-row", data: { downtime: d.name } }, head, bar, log, work);
  });
  let add: HTMLElement | null = null;
  if (ctl.editing) {
    const name = h("input", { cls: "fe-search fe-grow", data: { keep: "downtime-add-name" }, attrs: { type: "text", placeholder: "New activity", "aria-label": "Activity to add" },
      on: { keydown: (e: KeyboardEvent) => { if (e.key === "Enter") go(); } } }) as HTMLInputElement;
    const target = h("input", { cls: "fe-bar-amt", data: { keep: "downtime-add-target" }, attrs: { type: "number", min: "1", placeholder: "???", "aria-label": "Target, empty while unknown" } }) as HTMLInputElement;
    const unit = h("input", { cls: "fe-search", data: { keep: "downtime-add-unit" }, attrs: { type: "text", placeholder: "hours", "aria-label": "Unit of work" } }) as HTMLInputElement;
    const go = () => { if (!name.value.trim()) return;
      const t = Math.trunc(+target.value);
      ctl.dispatch({ type: "downtimeAdd", name: name.value, ...(t > 0 ? { target: t } : {}), ...(unit.value.trim() ? { unit: unit.value } : {}) }); };
    add = h("div", { cls: "fe-kv fe-downtime-add" }, name, target, unit, h("button", { cls: "fe-btn", text: "Add", data: { act: "downtime-add" }, on: { click: go } }));
  }
  const el = card("Downtime",
    ...(rows.length ? rows : [h("div", { cls: "fe-faint", text: "Nothing under way." })]), add);
  if (!c.downtime.length && !ctl.editing) el.hidden = true;
  return el;
}
