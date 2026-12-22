import { useEffect, useRef } from "react";
import "./styles/WhatIDo.css";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import onDebouncedResize from "./utils/debouncedResize";

const WhatIDo = () => {
  const containerRef = useRef<(HTMLDivElement | null)[]>([]);
  const boxInRef = useRef<HTMLDivElement | null>(null);
  const setRef = (el: HTMLDivElement | null, index: number) => {
    containerRef.current[index] = el;
  };
  useEffect(() => {
    const isTouch = ScrollTrigger.isTouch || "ontouchstart" in window;

    // Store stable references so cleanup can remove the exact same listeners
    const clickHandlers: Array<{ el: HTMLDivElement; handler: () => void }> = [];

    // Keyboard: Enter/Space toggle a box the same way a tap does
    const keyHandlers: Array<{ el: HTMLDivElement; handler: (e: KeyboardEvent) => void }> = [];
    containerRef.current.forEach((container) => {
      if (!container) return;
      const handler = (e: KeyboardEvent) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        handleClick(container);
      };
      keyHandlers.push({ el: container, handler });
      container.addEventListener("keydown", handler);
    });

    if (isTouch) {
      containerRef.current.forEach((container) => {
        if (container) {
          container.classList.remove("what-noTouch");
          const handler = () => handleClick(container);
          clickHandlers.push({ el: container, handler });
          container.addEventListener("click", handler);
        }
      });
    }

    // Narrow windows with a mouse: an open card makes the section taller, so cards
    // that glide under a resting mouse opened and closed by themselves and the whole
    // page below jumped. While scrolling only the card that is already open reacts;
    // the others wait for the mouse itself to move
    const cards = containerRef.current.filter((card) => card !== null);
    let mouseAt = "";
    const holdCards = () => {
      if (window.innerWidth > 1024) return;
      cards.forEach((card) => card.matches(":hover") || card.classList.remove("what-noTouch"));
    };
    const releaseCards = (e: PointerEvent) => {
      // Browsers also report a "move" when the page moves under the mouse
      const at = `${e.clientX},${e.clientY}`;
      if (at === mouseAt) return;
      mouseAt = at;
      cards.forEach((card) => card.classList.add("what-noTouch"));
    };
    if (!isTouch) {
      window.addEventListener("scroll", holdCards, { passive: true });
      window.addEventListener("pointermove", releaseCards, { passive: true });
    }

    // Mobile (<= 1024px): reveal .what-box-in with fade + trigger sub-animations.
    // Checked per call, not once at mount: an iPad window resized across 1024px
    // must still get the reveal (the desktop layout shows the box via GSAP instead)
    const boxIn = boxInRef.current;
    let revealed = false;

    const checkReveal = () => {
      if (revealed || !boxIn || window.innerWidth > 1024) return;
      const rect = boxIn.getBoundingClientRect();
      // Also when already scrolled past (a resize below 1024px further down the page)
      if (rect.top < window.innerHeight * 0.85) {
        revealed = true;
        boxIn.style.transition = "opacity 0.6s ease";
        boxIn.style.opacity = "1";
        setTimeout(() => boxIn.classList.add("revealed"), 100);
        window.removeEventListener("scroll", checkReveal, true);
        removeResize();
      }
    };

    window.addEventListener("scroll", checkReveal, true);
    const removeResize = onDebouncedResize(checkReveal);
    checkReveal();

    return () => {
      window.removeEventListener("scroll", holdCards);
      window.removeEventListener("pointermove", releaseCards);
      window.removeEventListener("scroll", checkReveal, true);
      removeResize();
      // Remove with the exact same function references
      clickHandlers.forEach(({ el, handler }) => {
        el.removeEventListener("click", handler);
      });
      keyHandlers.forEach(({ el, handler }) => el.removeEventListener("keydown", handler));
    };
  }, []);

  // The cards size to their own content (WhatIDo.css), so the section's height
  // can change with the window width or the fonts loading. Scroll triggers below
  // it (pins, hash jumps, lazy sections) measured the old height: refresh them
  // when the resting height changes. Not while a card is open, which changes it
  // only until the pointer leaves
  useEffect(() => {
    const boxIn = boxInRef.current;
    if (!boxIn) return;
    let lastHeight = -1;
    let refreshTimer: number | undefined;
    // Compare only once the height has settled: a card closing animates
    // .what-more back to 0fr after :hover is gone, and every intermediate height
    // used to count as a change. Each refresh re-renders the timeline's
    // .what-box-in display none -> flex, which replays the entrance animations
    const settle = () => {
      const busy = containerRef.current.some(
        (c) =>
          !!c &&
          (c.matches(":hover") ||
            c.classList.contains("what-content-active") ||
            c.classList.contains("what-sibling"))
      );
      const height = boxIn.offsetHeight;
      if (busy || height === lastHeight) return;
      const first = lastHeight < 0;
      lastHeight = height;
      if (!first) ScrollTrigger.refresh();
    };
    const observer = new ResizeObserver(() => {
      clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(settle, lastHeight < 0 ? 0 : 150);
    });
    observer.observe(boxIn);
    return () => {
      observer.disconnect();
      clearTimeout(refreshTimer);
    };
  }, []);

  return (
    <div className="whatIDO">
      <div className="what-box">
        <h2 className="title">
          W<span className="hat-h2">HAT</span>
          <div>
            I<span className="do-h2"> DO</span>
          </div>
        </h2>
      </div>
      <div className="what-box">
        <div className="what-box-in" ref={boxInRef}>
          <div className="what-border2" aria-hidden="true">
            <svg width="100%">
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="100%"
                stroke="white"
                strokeWidth="2"
                strokeDasharray="7,7"
              />
              <line
                x1="100%"
                y1="0"
                x2="100%"
                y2="100%"
                stroke="white"
                strokeWidth="2"
                strokeDasharray="7,7"
              />
            </svg>
          </div>
          <div
            className="what-content what-noTouch"
            ref={(el) => setRef(el, 0)}
            role="button"
            tabIndex={0}
            aria-expanded="false"
          >
            <div className="what-border1" aria-hidden="true">
              <svg height="100%">
                <line
                  x1="0"
                  y1="0"
                  x2="100%"
                  y2="0"
                  stroke="white"
                  strokeWidth="2"
                  strokeDasharray="6,6"
                />
                <line
                  x1="0"
                  y1="100%"
                  x2="100%"
                  y2="100%"
                  stroke="white"
                  strokeWidth="2"
                  strokeDasharray="6,6"
                />
              </svg>
            </div>
            <div className="what-corner" aria-hidden="true"></div>

            <div className="what-content-in">
              <h3>FRONTEND</h3>
              <h4>Building Interactive UIs</h4>
              <p>
                Crafting performant, responsive interfaces with modern frameworks.
                From SPAs to full-stack web apps, I deliver polished user experiences.
              </p>
              <div className="what-more">
                <div>
                  <h5>Skillset & tools</h5>
                  <div className="what-content-flex">
                    <div className="what-tags">React</div>
                    <div className="what-tags">JavaScript</div>
                    <div className="what-tags">TypeScript</div>
                    <div className="what-tags">HTML5</div>
                    <div className="what-tags">CSS3</div>
                    <div className="what-tags">Tkinter</div>
                  </div>
                </div>
              </div>
              <div className="what-arrow" aria-hidden="true"></div>
            </div>
          </div>
          <div
            className="what-content what-noTouch"
            ref={(el) => setRef(el, 1)}
            role="button"
            tabIndex={0}
            aria-expanded="false"
          >
            <div className="what-border1" aria-hidden="true">
              <svg height="100%">
                <line
                  x1="0"
                  y1="100%"
                  x2="100%"
                  y2="100%"
                  stroke="white"
                  strokeWidth="2"
                  strokeDasharray="6,6"
                />
              </svg>
            </div>
            <div className="what-corner" aria-hidden="true"></div>
            <div className="what-content-in">
              <h3>BACKEND & AUTOMATION</h3>
              <h4>Scalable Solutions & Tooling</h4>
              <p>
                Building automation tools, APIs, and backend systems. From
                network health checks to RPA agents, I build software that
                streamlines operations.
              </p>
              <div className="what-more">
                <div>
                  <h5>Skillset & tools</h5>
                  <div className="what-content-flex">
                    <div className="what-tags">Python</div>
                    <div className="what-tags">Java</div>
                    <div className="what-tags">C++</div>
                    <div className="what-tags">SQL</div>
                    <div className="what-tags">Node.js</div>
                    <div className="what-tags">Express</div>
                    <div className="what-tags">Selenium</div>
                    <div className="what-tags">AWS</div>
                  </div>
                </div>
              </div>
              <div className="what-arrow" aria-hidden="true"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhatIDo;

function handleClick(container: HTMLDivElement) {
  const active = container.classList.toggle("what-content-active");
  container.setAttribute("aria-expanded", String(active));
  container.classList.remove("what-sibling");
  if (container.parentElement) {
    const siblings = Array.from(container.parentElement.children);

    siblings.forEach((sibling) => {
      if (sibling !== container) {
        sibling.classList.remove("what-content-active");
        if (sibling.hasAttribute("aria-expanded")) sibling.setAttribute("aria-expanded", "false");
        sibling.classList.toggle("what-sibling");
      }
    });
  }
}
