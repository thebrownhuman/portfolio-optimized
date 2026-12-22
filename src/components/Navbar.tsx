import { lazy, Suspense, useEffect } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import HoverLinks from "./HoverLinks";
import "./styles/Navbar.css";
import { scrollMode, showScrollBadge } from "./utils/scrollMode";
import {
  createSmoother,
  killSmoother,
  scrollToSection,
  setScrollPaused,
  smoother,
} from "./utils/smoother";
import { traceNavTap } from "./utils/debugProbe";
import { DEBUG } from "./utils/debug";

// Debug builds only: production builds drop the badge chunk entirely
const GpuBadge = DEBUG ? lazy(() => import("./GpuBadge")) : null;

const Navbar = () => {
  useEffect(() => {
    createSmoother();
    if (smoother) smoother.scrollTop(0);
    else window.scrollTo(0, 0);
    if (scrollMode === "normalize") ScrollTrigger.normalizeScroll(true);
    setScrollPaused(true);

    const clickHandlers: Array<{ el: HTMLElement; handler: (e: Event) => void }> = [];
    const links = document.querySelectorAll(".header ul a");
    links.forEach((elem) => {
      const element = elem as HTMLAnchorElement;
      let downAt: number | undefined;
      const onDown = () => (downAt = performance.now());
      const handler = (e: Event) => {
        const section = element.getAttribute("data-href");
        // Links without data-href (/projects) are real page loads
        if (!section) return;
        e.preventDefault();
        traceNavTap(section, downAt);
        scrollToSection(section);
      };
      element.addEventListener("click", handler);
      element.addEventListener("pointerdown", onDown, { passive: true });
      clickHandlers.push({ el: element, handler });
      clickHandlers.push({ el: element, handler: onDown });
    });

    return () => {
      clickHandlers.forEach(({ el, handler }) => {
        el.removeEventListener("click", handler);
        el.removeEventListener("pointerdown", handler);
      });
      killSmoother();
      if (scrollMode === "normalize") ScrollTrigger.normalizeScroll(false);
    };
  }, []);
  return (
    <>
      {showScrollBadge && <div className="scroll-mode-badge">scroll: {scrollMode}</div>}
      {GpuBadge && (
        <Suspense fallback={null}>
          <GpuBadge />
        </Suspense>
      )}
      <div className="header">
        <a href="/#" className="navbar-title" data-cursor="disable">
          SM
        </a>
        <a
          href="mailto:thebrownhuman@gmail.com"
          className="navbar-connect"
          data-cursor="disable"
        >
          thebrownhuman@gmail.com
        </a>
        <ul>
          <li>
            <a data-href="#about" href="#about">
              <HoverLinks text="ABOUT" />
            </a>
          </li>
          <li>
            <a data-href="#work" href="#work">
              <HoverLinks text="WORK" />
            </a>
          </li>
          <li>
            <a data-href="#contact" href="#contact">
              <HoverLinks text="CONTACT" />
            </a>
          </li>
        </ul>
      </div>

      <div className="landing-circle1" aria-hidden="true"></div>
      <div className="landing-circle2" aria-hidden="true"></div>
      <div className="nav-fade" aria-hidden="true"></div>
    </>
  );
};

export default Navbar;
