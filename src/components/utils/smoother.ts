import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { smootherSettings, usesSmoother } from "./scrollMode";
import { prefersReducedMotion } from "./reducedMotion";

gsap.registerPlugin(ScrollSmoother, ScrollTrigger);

// undefined with native scroll (touch screens, reduced motion)
export let smoother: ScrollSmoother | undefined;

export function createSmoother() {
  if (!usesSmoother) return;
  // The browser's own smooth scrolling (index.css) and the smoother interrupt each
  // other, and the page stops short of its target
  document.documentElement.style.scrollBehavior = "auto";
  smoother = ScrollSmoother.create({
    wrapper: "#smooth-wrapper",
    content: "#smooth-content",
    ...smootherSettings,
    smoothTouch: false,
    autoResize: true,
    ignoreMobileResize: true,
    onFocusIn: (_self: ScrollSmoother, e: Event) => {
      if (e.target instanceof HTMLElement) showFocused(e.target);
      return false;
    },
  });
}

export function killSmoother() {
  smoother?.kill();
  smoother = undefined;
  document.documentElement.style.scrollBehavior = "";
}

// Lock scrolling until the intro finishes (initialFX unlocks it)
export function setScrollPaused(paused: boolean) {
  smoother?.paused(paused);
}

// Calls back once the page has stood still for a moment, the glide included
export function onceStill(callback: () => void) {
  let last = NaN;
  let still = 0;
  const check = (_time: number, delta: number) => {
    const top = smoother ? smoother.scrollTop() : window.scrollY;
    still = Math.abs(top - last) < 0.1 ? still + delta : 0;
    last = top;
    if (still < 200) return;
    gsap.ticker.remove(check);
    callback();
  };
  gsap.ticker.add(check);
  return () => gsap.ticker.remove(check);
}

// ScrollSmoother's own scrollTo() and focus handling miss their target with
// speed != 1: they clamp the content offset to the native scroll range, and they
// measure sections that a scroll timeline has shifted at that moment. This is
// the element's place in the layout, transforms ignored
function layoutTop(el: HTMLElement) {
  const content = smoother!.content() as HTMLElement;
  let top = 0;
  for (let e: Element | null = el; e instanceof HTMLElement && e !== content; e = e.offsetParent) {
    top += e.offsetTop;
  }
  return top;
}

// Content px (what smoother.scrollTop takes) per native scroll px
const { speed } = smootherSettings;
const clampTop = (top: number) =>
  gsap.utils.clamp(0, ScrollTrigger.maxScroll(window) * speed, top);

export function scrollToSection(selector: string, glide = true) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  if (!smoother) {
    el.scrollIntoView({ behavior: glide && !prefersReducedMotion ? "smooth" : "auto", block: "start" });
    return;
  }
  const top = clampTop(layoutTop(el));
  // The smoother glides after the native scroll position; scrollTop() jumps
  if (glide) window.scrollTo(0, top / speed);
  else smoother.scrollTop(top);
}

const HEADER_HEIGHT = 100;

// Tabbing to something outside the view brings it to the middle, as the browser
// does with native scroll. Mouse clicks focus too, but never move the page
function showFocused(el: HTMLElement) {
  const content = smoother?.content();
  if (!content?.contains(el) || !el.matches(":focus-visible")) return;
  // Where it ends up once the page stops gliding, not where it is right now
  const top = layoutTop(el);
  const height = el.offsetHeight;
  const restingTop = top - window.scrollY * speed;
  if (restingTop >= HEADER_HEIGHT && restingTop + height <= innerHeight) return;
  smoother!.scrollTop(clampTop(top + height / 2 - innerHeight / 2));
}
