// Everything drawn with HTML: start screen, HUD, place card, map, résumé, touch controls
import { jobs, links, person, projectUrl, projects, skills } from "./content";
import type { Input } from "./input";
import { CROSS_W, CROSS_Z, DUNES, ISLAND, RING, ROAD_W, STREETS, places, type Place } from "./layout";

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

interface Hooks {
  travel: (p: Place) => void;
  actionFor: (p: Place) => PlaceAction | null;
  bestLap: () => number | null;
  dialog: (open: boolean) => void;
  carAt: () => { x: number; z: number };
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
  private carDot: SVGElement | null = null;

  /** Filled in by the game once it has loaded */
  hooks: Hooks = { travel() {}, actionFor: () => null, bestLap: () => null, dialog() {}, carAt: () => ({ x: 0, z: 0 }) };

  constructor() {
    this.buildResume();
    this.buildMap();
    document.body.classList.toggle("touch", this.touch);
    const keys: [string, string][] = [["WASD", "drive"], ["Shift", "boost"], ["Space", "brake"], ["H", "horn"], ["R", "back on the road"]];
    $("start-keys").append(...(this.touch ? ["Drive with the stick on the left."] : keys.flatMap(([k, t], i) => [i ? "  " : "", el("kbd", {}, k), ` ${t}`])));

    document.querySelectorAll<HTMLElement>("[data-open]").forEach((b) => b.addEventListener("click", () => this.open(b.dataset.open as "map" | "resume")));
    for (const id of ["map", "resume"]) {
      const dialog = $<HTMLDialogElement>(id);
      dialog.addEventListener("close", () => this.hooks.dialog(false));
      // Click on the backdrop closes
      dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
    }
  }

  open(id: "map" | "resume") {
    const dialog = $<HTMLDialogElement>(id);
    if (dialog.open) return;
    if (id === "map" && this.carDot) {
      const { x, z } = this.hooks.carAt();
      this.carDot.setAttribute("transform", `translate(${x} ${z})`);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    this.hooks.dialog(true);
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

  lap(time: number | null) {
    const chip = $("lap");
    chip.hidden = time === null;
    if (time !== null) chip.textContent = `Lap ${time.toFixed(1)} s`;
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

  private buildMap() {
    const go = (p: Place) => {
      $<HTMLDialogElement>("map").close();
      this.hooks.travel(p);
    };
    const groups: [string, Place["kind"][]][] = [
      ["Career", ["career"]], ["Projects", ["project"]], ["About", ["about", "education", "skills"]],
      ["Contact", ["contact"]], ["Play", ["bowling", "ramp", "lap"]],
    ];
    const list = el("div", { class: "map-list" });
    for (const [title, kinds] of groups) {
      const ul = el("ul");
      for (const p of places.filter((q) => kinds.includes(q.kind))) {
        const b = el("button", { type: "button" }, placeName(p));
        b.addEventListener("click", () => go(p));
        ul.append(el("li", {}, b));
      }
      list.append(el("h3", {}, title), ul);
    }
    list.append(el("p", { class: "map-foot" }, "Pick a place to jump there."));

    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    const add = (tag: string, attrs: Record<string, string | number>) => {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.append(node);
      return node;
    };
    svg.setAttribute("viewBox", `${-ISLAND.hx - 6} ${-ISLAND.hz - 6} ${2 * ISLAND.hx + 12} ${2 * ISLAND.hz + 12}`);
    // The buttons next to it do the same job for keyboards and screen readers
    svg.setAttribute("aria-hidden", "true");
    const rr = (s: typeof ISLAND, attrs: Record<string, string | number>) =>
      add("rect", { x: -s.hx, y: -s.hz, width: 2 * s.hx, height: 2 * s.hz, rx: s.r, ...attrs });
    rr(ISLAND, { fill: "#e2915c", stroke: "#f7cf94", "stroke-width": 5 });
    for (const [x, z, r] of DUNES) add("circle", { cx: x, cy: z, r: r * 0.8, fill: "#eba571" });
    rr(RING, { fill: "none", stroke: "#574560", "stroke-width": ROAD_W });
    for (const [x, z, hx, hz] of STREETS) add("rect", { x: x - hx, y: z - hz, width: 2 * hx, height: 2 * hz, fill: "#574560" });
    const name = add("text", { x: 0, y: -1, "text-anchor": "middle", "font-size": 7.5, "font-weight": 800, fill: "#fff4df" });
    name.textContent = "SHIVANSH";
    add("circle", { cx: 0, cy: CROSS_Z, r: CROSS_W / 2, fill: "#574560" });
    const colors: Partial<Record<Place["kind"], string>> = { career: "#17808a", project: "#ffbe1a", contact: "#ee5a3a" };
    for (const p of places) {
      const c = add("circle", { cx: p.x, cy: p.z, r: 2.8, class: "spot", fill: colors[p.kind] ?? "#f4709c", stroke: "#fff4df", "stroke-width": 0.9 });
      c.addEventListener("click", () => go(p));
      const title = document.createElementNS(NS, "title");
      title.textContent = placeName(p);
      c.append(title);
    }
    const labels: [string, number, number, string][] = [["Projects", 0, -48, "middle"], ["Career", -50, -8, "end"], ["Contact", 0, 55, "middle"], ["Play", 57, 31, "middle"]];
    for (const [label, x, y, anchor] of labels)
      add("text", { x, y, "text-anchor": anchor, "font-size": 7, "font-weight": 700, fill: "#2d1b33", class: "zone" }).textContent = label;
    const car = document.createElementNS(NS, "g");
    car.innerHTML = '<circle r="5" fill="#2d1b33" opacity=".25"/><circle r="2.6" fill="#2d1b33" stroke="#fff4df" stroke-width="1.1"/>';
    car.style.pointerEvents = "none";
    svg.append(car);
    this.carDot = car;

    $("map").append(this.head("map", "Map"), el("div", { class: "dialog-body map-grid" }, svg as unknown as HTMLElement, list));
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
