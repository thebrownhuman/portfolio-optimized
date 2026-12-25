// Everything drawn with HTML: start screen, HUD, place card, map, résumé, touch controls
import { jobs, links, person, projectUrl, projects, skills } from "./content";
import { GOALS, PAINTS, type Goal, type Goals, type Paint } from "./goals";
import type { Input } from "./input";
import { places, type Place } from "./layout";
import type { MapLayer } from "./mapView";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Builds an element; strings become text nodes, so content never needs escaping */
function el(tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

const external = { target: "_blank", rel: "noopener noreferrer" };

export interface PlaceAction { label: string; run?: () => void; href?: string }

type DialogId = "map" | "resume" | "goals";

interface Hooks {
  travel: (p: Place) => void;
  actionFor: (p: Place) => PlaceAction | null;
  bestLap: () => number | null;
  dialog: (open: DialogId | null) => void;
  paint: (p: Paint) => void;
}

const placeName = (p: Place) => {
  if (p.kind === "career") return jobs[p.index].company + (p.id === "ge-intern" ? " (intern)" : "");
  if (p.kind === "project") return projects[p.index].title;
  if (p.kind === "contact") return links[p.index].label;
  return { about: "About me", education: "Education", skills: "Skills", bowling: "Bug bowling", ramp: "Stunt ramp", lap: "Lap timer" }[p.kind];
};

export class UI {
  readonly touch = matchMedia("(pointer: coarse)").matches;
  private toastTimer = 0;
  private action: HTMLElement | null = null;
  /** Goals that wait to be shown */
  private news: { goal: Goal; paint?: Paint }[] = [];
  private telling = false;
  map!: MapLayer;

  /** Filled in by the game once it has loaded */
  hooks: Hooks = { travel() {}, actionFor: () => null, bestLap: () => null, dialog() {}, paint() {} };

  constructor() {
    this.buildResume();
    this.buildMap();
    document.body.classList.toggle("touch", this.touch);
    const keys: [string, string][] = [["WASD", "drive"], ["Shift", "boost"], ["Space", "brake"], ["J", "hop"], ["H", "horn"], ["R", "back on the road"], ["P", "photo"], ["G", "goals"]];
    $("start-keys").append(...(this.touch ? ["Drive with the stick on the left."] : keys.flatMap(([k, t], i) => [i ? "  " : "", el("kbd", {}, k), ` ${t}`])));

    document.querySelectorAll<HTMLElement>("[data-open]").forEach((b) => b.addEventListener("click", () => this.open(b.dataset.open as DialogId)));
    for (const id of ["map", "resume", "goals"]) {
      const dialog = $<HTMLDialogElement>(id);
      dialog.addEventListener("close", () => {
        document.body.classList.remove("mapping");
        this.hooks.dialog(null);
      });
      // Click on the backdrop closes
      if (id !== "map") dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
    }
  }

  open(id: DialogId) {
    const dialog = $<HTMLDialogElement>(id);
    if (dialog.open) return;
    dialog.showModal();
    dialog.scrollTop = 0;
    document.body.classList.toggle("mapping", id === "map");
    this.hooks.dialog(id);
  }

  get dialogOpen() {
    return !!document.querySelector("dialog[open]");
  }

  // ---- start

  ready(start: () => void) {
    const go = $<HTMLButtonElement>("go");
    go.disabled = false;
    go.textContent = "Start driving";
    if (!this.dialogOpen) go.focus({ preventScroll: true });
    go.addEventListener("click", () => {
      $("start").classList.add("gone");
      $("start").inert = true;
      $("hud").hidden = false;
      go.blur();
      start();
    }, { once: true });
  }

  failed() {
    const go = $<HTMLButtonElement>("go");
    go.textContent = "3D is not available here";
    // The game may have stopped halfway, so nothing in it can be told about open dialogs
    this.hooks.dialog = () => {};
    this.open("resume");
  }

  // ---- HUD

  toast(text: string, ms = 2600) {
    const t = $("toast");
    t.textContent = text;
    t.classList.add("on");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove("on"), ms);
  }

  coffees(found: number, total: number) {
    $("coffee-count").textContent = `${found} / ${total}`;
  }

  /** List and paints, drawn anew whenever something changed */
  goals(goals: Goals, paint: Paint) {
    $("goal-count").textContent = `${goals.count} / ${GOALS.length}`;
    const paints = PAINTS.map((p) => {
      const mine = goals.owns(p);
      const left = p.goals - goals.count;
      const button = el("button", { type: "button", class: "paint", style: `--paint: ${p.hex}`, "aria-pressed": String(p === paint), ...(mine ? {} : { disabled: "" }) },
        el("span", { class: "dot", "aria-hidden": "true" }), el("span", {}, p.name), ...(mine ? [] : [el("span", { class: "left" }, `${left} more ${left === 1 ? "goal" : "goals"}`)]));
      button.addEventListener("click", () => {
        this.hooks.paint(p);
        document.querySelector<HTMLElement>(".paint[aria-pressed=true]")?.focus();
      });
      return button;
    });
    const list = GOALS.map((g) => {
      const done = goals.reached(g.id);
      const some = g.of && !done ? ` (${goals.progress(g.id)} of ${g.of})` : "";
      return el("li", done ? { class: "done" } : {}, el("span", { class: "tick", "aria-hidden": "true" }), el("div", {}, el("h3", {}, g.title, ...(done ? [el("span", { class: "sr" }, ", reached")] : [])), el("p", {}, g.hint + some)));
    });
    $("goals").replaceChildren(this.head("goals", "Goals"), el("div", { class: "dialog-body" }, el("div", { class: "paints", role: "group", "aria-label": "Paint" }, ...paints), el("ul", { class: "goal-list" }, ...list)));
  }

  reached(goal: Goal, paint?: Paint) {
    this.news.push({ goal, paint });
    if (!this.telling) this.tell();
  }

  private tell() {
    const next = this.news.shift();
    this.telling = !!next;
    const box = $("reached");
    if (!next) return;
    box.replaceChildren(el("span", { class: "tick", "aria-hidden": "true" }), el("div", {}, el("strong", {}, next.goal.title), el("p", {}, next.paint ? `Goal reached. New paint: ${next.paint.name}` : "Goal reached")));
    box.classList.add("on");
    setTimeout(() => {
      box.classList.remove("on");
      setTimeout(() => this.tell(), 450);
    }, 4200);
  }

  /** gap: seconds behind (+) or ahead (-) of the ghost, null without one */
  lap(time: number | null, gap: number | null = null) {
    $("lap").hidden = time === null;
    if (time === null) return;
    $("lap-time").textContent = `Lap ${time.toFixed(1)} s`;
    const chip = $("lap-gap");
    chip.hidden = gap === null;
    if (gap === null) return;
    const behind = gap >= 0.05;
    chip.classList.toggle("behind", behind);
    chip.textContent = `${behind ? "+" : "−"}${Math.abs(gap).toFixed(1)}`;
  }

  pressed(id: "night" | "sound", on: boolean) {
    $(id).setAttribute("aria-pressed", String(on));
  }

  onClick(id: string, run: () => void) {
    $(id).addEventListener("click", () => {
      run();
      // Give the keyboard back to the game
      $(id).blur();
    });
  }

  showPlace(p: Place | null) {
    const card = $("card");
    this.action = null;
    if (!p) {
      card.classList.remove("on");
      return;
    }
    $("toast").classList.remove("on");
    const { title, sub, text } = this.describe(p);
    card.replaceChildren(el("h2", {}, title), el("p", { class: "sub" }, sub));
    if (text) card.append(el("p", { class: "text" }, text));
    const action = this.hooks.actionFor(p);
    if (action) {
      const button = action.href
        ? el("a", { class: "button primary", href: action.href, ...(action.href.startsWith("mailto:") ? {} : external) }, action.label)
        : el("button", { class: "button primary", type: "button" }, action.label);
      button.append(el("kbd", {}, "Enter"));
      if (action.run) button.addEventListener("click", () => { action.run!(); button.blur(); });
      card.append(button);
      this.action = button;
    }
    card.classList.add("on");
  }

  runAction() {
    this.action?.click();
  }

  private describe(p: Place): { title: string; sub: string; text?: string } {
    switch (p.kind) {
      case "career": {
        const job = jobs[p.index];
        return { title: job.role, sub: `${job.company}, ${job.when === "Now" ? "now" : job.when}`, text: job.text };
      }
      case "project": {
        const project = projects[p.index];
        return { title: project.title, sub: project.category, text: `Built with ${project.tools}.` };
      }
      case "contact":
        return { title: links[p.index].label, sub: links[p.index].handle };
      case "about":
        return { title: person.name, sub: `${person.role} at ${person.company}, ${person.place}`, text: person.about };
      case "education":
        return { title: person.education.degree, sub: person.education.school };
      case "skills":
        return { title: "Skills", sub: "Every crate is one. Drive through them.", text: skills.join(", ") };
      case "bowling":
        return { title: "Bug bowling", sub: "Push the ball down the lane and clear all ten bugs." };
      case "ramp":
        return { title: "Stunt ramp", sub: this.touch ? "Hold Boost and aim for the ramp." : "Hold Shift and aim for the ramp." };
      case "lap": {
        const best = this.hooks.bestLap();
        return { title: "Lap timer", sub: "The clock starts at the line. Drive the whole ring road.", text: best === null ? undefined : `Your best lap: ${best.toFixed(1)} s` };
      }
    }
  }

  // ---- touch

  bindTouch(input: Input, press: { horn: () => void; reset: () => void }, cameraYaw: () => number) {
    if (!this.touch) return;
    $("touch").hidden = false;
    const stick = $("stick");
    const knob = $("knob");
    let id: number | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const r = stick.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const reach = r.width / 2 - 14;
      const length = Math.hypot(dx, dy);
      const k = Math.min(1, reach / (length || 1));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const strength = Math.min(1, length / reach);
      input.aim = strength < 0.18 ? null : { heading: Math.atan2(dx, dy) + cameraYaw(), strength };
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      input.aim = null;
      knob.style.transform = "";
    };
    stick.addEventListener("pointerdown", (e) => {
      id = e.pointerId;
      stick.setPointerCapture(id);
      move(e);
    });
    stick.addEventListener("pointermove", move);
    stick.addEventListener("pointerup", end);
    stick.addEventListener("pointercancel", end);
    for (const [button, key] of [["t-brake", "brake"], ["t-boost", "boost"]]) {
      const b = $(button);
      b.addEventListener("pointerdown", (e) => {
        b.setPointerCapture(e.pointerId);
        b.classList.add("down");
        input.held.add(key);
      });
      for (const type of ["pointerup", "pointercancel"]) b.addEventListener(type, () => {
        b.classList.remove("down");
        input.held.delete(key);
      });
    }
    $("t-horn").addEventListener("pointerdown", press.horn);
    $("t-reset").addEventListener("click", press.reset);
    addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ---- dialogs

  private head(id: string, title: string, ...actions: HTMLElement[]) {
    const close = el("button", { class: "button", type: "button" }, "Close");
    close.addEventListener("click", () => $<HTMLDialogElement>(id).close());
    return el("div", { class: "dialog-head" }, el("h2", { id: `${id}-title` }, title), el("div", { class: "head-actions" }, ...actions, close));
  }

  /** Buttons that float over the island; the game keeps them in place (mapView.ts) */
  private buildMap() {
    const dialog = $<HTMLDialogElement>("map");
    const spots = places.map((place) => {
      const button = el("button", { type: "button", class: `spot ${place.kind}` }, el("span", { class: "gem", "aria-hidden": "true" }), el("span", { class: "name" }, placeName(place)));
      button.addEventListener("click", () => {
        this.hooks.travel(place);
        dialog.close();
      });
      return { place, button };
    });
    const car = el("div", { class: "you", "aria-hidden": "true" });
    const back = el("button", { type: "button", class: "chip", autofocus: "" }, "Back to the car");
    back.addEventListener("click", () => dialog.close());
    dialog.append(
      el("h2", { id: "map-title", class: "sr" }, "Map"),
      ...spots.map((s) => s.button), car,
      el("div", { class: "map-bar" }, el("p", {}, "Pick a place to go there"), back));
    this.map = { root: dialog, spots, car };
  }

  private buildResume() {
    const print = el("button", { class: "button primary", type: "button" }, "Print or save PDF");
    print.addEventListener("click", () => window.print());
    const cv = el("div", { class: "dialog-body cv" },
      el("p", { class: "lead" }, `${person.role} at ${person.company}, ${person.place}`),
      el("ul", { class: "contact-row" }, ...links.filter((l) => l.id !== "instagram").map((l) =>
        el("li", {}, el("a", { href: l.url, ...(l.id === "email" ? {} : external) }, l.id === "email" ? l.handle : l.label))),
        el("li", {}, el("a", { href: person.site, ...external }, "shivanshmishra.com"))),
      el("p", {}, person.about),
      el("h3", {}, "Experience"),
      ...[...jobs].reverse().map((job) =>
        el("div", { class: "job" },
          el("h4", {}, `${job.role}, ${job.company}`),
          el("p", { class: "when" }, job.when),
          el("p", {}, job.text))),
      el("h3", {}, "Projects"),
      el("ul", { class: "projects" }, ...projects.map((p) =>
        el("li", {}, el("h4", {}, el("a", { href: projectUrl(p), ...external }, p.title)), el("p", {}, `${p.category}. ${p.tools}.`)))),
      el("h3", {}, "Skills"),
      el("p", {}, skills.join(", ")),
      el("h3", {}, "Education"),
      el("h4", {}, person.education.degree),
      el("p", {}, person.education.school));
    $("resume").append(this.head("resume", person.name, print), cv);
  }
}
