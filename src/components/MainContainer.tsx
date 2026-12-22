import {
  lazy,
  PropsWithChildren,
  Ref,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import About from "./About";
import Career from "./Career";
import Contact from "./Contact";
import Cursor from "./Cursor";
import ErrorBoundary from "./ErrorBoundary";
import Landing from "./Landing";
import Navbar from "./Navbar";
import SocialIcons from "./SocialIcons";
import WhatIDo from "./WhatIDo";
import Work from "./Work";
import TechStackLite from "./TechStackLite";
import { span } from "./utils/perfSpan";
import { onceStill } from "./utils/smoother";
import setSplitText from "./utils/splitText";
import onDebouncedResize from "./utils/debouncedResize";

const importTechStack = () => import("./TechStack");
const TechStack = lazy(importTechStack);

// Same box as TechStack's root (.techstack sets the height), so swapping in the
// real section causes no layout shift
const TechStackPlaceholder = ({ innerRef }: { innerRef?: Ref<HTMLDivElement> }) => (
  <div className="techstack" ref={innerRef}>
    <h2> My Techstack</h2>
  </div>
);

// TechStack pulls in rapier (~2MB JS + wasm) and sits at the bottom of the page,
// so it is only fetched once the page is open and the visitor moves the mouse or
// scrolls. Building it holds up the page for a moment: that happens while the page
// stands still, or at the latest when the section comes within a viewport of the
// screen. The mouse usually moves first, so it is built before any scrolling
const INTRO_MS = 2000; // The opening animation stays clear of it
const LazyTechStack = () => {
  const [near, setNear] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    // ScrollTrigger rather than an IntersectionObserver: under ScrollSmoother the
    // content sits in a fixed, overflow-hidden wrapper that clips the observer,
    // so a rootMargin would never take effect
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top bottom+=100%",
      once: true,
      onEnter: () => setNear(true),
    });
    let live = true;
    let introTimer: number | undefined;
    let cancelStill: (() => void) | undefined;
    const buildOnceStill = () => {
      // A failed download shows up again, and is handled, when the section mounts
      importTechStack().then(() => {
        if (live) cancelStill ??= onceStill(() => setNear(true));
      }, () => {});
    };
    const onMouseMove = () => {
      // Not while the page loads: the character needs the bandwidth
      if (!document.querySelector(".main-active")) return;
      window.removeEventListener("pointermove", onMouseMove);
      introTimer = window.setTimeout(buildOnceStill, INTRO_MS);
    };
    window.addEventListener("pointermove", onMouseMove, { passive: true });
    window.addEventListener("scroll", buildOnceStill, { once: true, passive: true });
    return () => {
      live = false;
      trigger.kill();
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("scroll", buildOnceStill);
      clearTimeout(introTimer);
      cancelStill?.();
    };
  }, [near]);

  if (!near) {
    return <TechStackPlaceholder innerRef={ref} />;
  }
  return (
    // No WebGL, or the chunk didn't load: the phones' version instead of the 3D one
    <ErrorBoundary fallback={<TechStackLite />}>
      <Suspense fallback={<TechStackPlaceholder />}>
        <TechStack />
      </Suspense>
    </ErrorBoundary>
  );
};

const MainContainer = ({ children }: PropsWithChildren) => {
  const [isDesktopView, setIsDesktopView] = useState<boolean>(
    window.innerWidth > 1024
  );
  // The character renders into one detached node that moves between the desktop
  // slot (fixed, over the page) and the mobile slot (inside the landing). Moving
  // the node instead of rendering the children in two places keeps a single Scene
  // across the 1024px breakpoint: no model reload, no second canvas, no reset pose
  const [charHost] = useState(() => {
    const el = document.createElement("div");
    el.style.display = "contents";
    return el;
  });
  const desktopSlot = useRef<HTMLDivElement>(null);
  const mobileSlot = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const slot = (isDesktopView ? desktopSlot : mobileSlot).current;
    if (slot && charHost.parentNode !== slot) slot.appendChild(charHost);
  }, [isDesktopView, charHost]);

  useEffect(() => {
    const resizeHandler = () => {
      span("setSplitText", setSplitText);
      // Commit the layout swap now, so the timelines rebuilt and the
      // ScrollTrigger.refresh that follow this callback measure the new layout
      flushSync(() => setIsDesktopView(window.innerWidth > 1024));
    };
    span("setSplitText", setSplitText);
    return onDebouncedResize(resizeHandler);
  }, []);

  return (
    <div className="container-main">
      <a className="skip-link" href="#landingDiv">
        Skip to content
      </a>
      <Cursor />
      <Navbar />
      <SocialIcons />
      {createPortal(children, charHost)}
      <div ref={desktopSlot} style={{ display: "contents" }} />
      <div id="smooth-wrapper">
        <div id="smooth-content">
          <div className="container-main">
            <Landing>
              <div ref={mobileSlot} style={{ display: "contents" }} />
            </Landing>
            <About />
            <WhatIDo />
            <Career />
            <Work />
            {isDesktopView ? (
              <LazyTechStack />
            ) : (
              <TechStackLite />
            )}
            <Contact />
          </div>
        </div>
      </div>
    </div>
  );
};

export default MainContainer;
