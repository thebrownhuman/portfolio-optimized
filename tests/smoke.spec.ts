import { expect, test, type Page } from "playwright/test";

const SUB_PAGES = [
  "/projects",
  "/projects/solid-starters",
  "/projects/radix",
  "/projects/bond-cancellation",
  "/projects/sapphire",
  "/projects/mpro",
  "/about",
];
const PAGES = ["/", ...SUB_PAGES];
const DESKTOP = { width: 1440, height: 900 };

// Without a graphics card Chromium gets the picture version of the character
// (deviceTier.ts), which opens without the loader
async function openHome(page: Page, address = "/") {
  await page.goto(address);
  await expect(page.locator("main.main-active")).toBeAttached({ timeout: 30_000 });
  await expect(page.locator(".loading-screen")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("#contact")).toBeAttached();
}

const top = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => Math.round(el.getBoundingClientRect().top));

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// How far heading text reaches past the window's right edge. The smooth-scroll
// frame cuts such text off without the page itself getting wider
const cutHeadings = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main h1, main h2, main h3")]
      .filter((h) => h.checkVisibility())
      .filter((h) => {
        const text = document.createRange();
        text.selectNodeContents(h);
        return text.getBoundingClientRect().right > document.documentElement.clientWidth + 1;
      })
      .map((h) => h.textContent),
  );

for (const path of PAGES) {
  test(`${path} opens cleanly and fits every width`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));

    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    if (path === "/") await openHome(page);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page).toHaveTitle(/Shivansh Mishra/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://shivanshmishra.com${path}`,
    );
    for (const width of [320, 390, 820, 1100, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(300);
      expect(await sidewaysScroll(page), `sideways scroll at ${width}px`).toBe(0);
      if (path !== "/") expect(await cutHeadings(page), `cut headings at ${width}px`).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("an unknown address gives a 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.locator("main h1")).toHaveText("Page not found");
});

test("nothing links to /about, and the photo is only there", async ({ page }) => {
  for (const path of PAGES.filter((p) => p !== "/about")) {
    const html = await (await page.request.get(path)).text();
    expect(html, path).not.toMatch(/<a[^>]*href="[^"]*\/about"/);
    await page.goto(path);
    if (path === "/") await openHome(page);
    await expect(page.locator('a[href$="/about"]'), path).toHaveCount(0);
    await expect(page.locator('img[src*="shivansh"]'), path).toHaveCount(0);
  }
});

test("menu links land on their section from anywhere on the page", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  const go = (name: string) => page.locator(".header ul a", { hasText: name }).click();
  for (const from of ["ABOUT", "CONTACT"]) {
    await go(from);
    await page.waitForTimeout(1500);
    await go("WORK");
    await expect.poll(() => top(page, "#work").then(Math.abs), { timeout: 8000 }).toBeLessThanOrEqual(2);
  }
  await page.locator(".navbar-title").first().click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

for (const path of ["/", "/projects"]) {
  test(`tabbing through ${path} keeps the focused control on screen`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    if (path === "/") await openHome(page);
    else await page.goto(path);
    // Smooth scrolling has started
    await expect(page.locator("#smooth-content")).toHaveAttribute("style", /transform/);
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const done = await page.evaluate(() => document.activeElement === document.body);
      if (done) return;
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const r = document.activeElement!.getBoundingClientRect();
              return r.bottom > 0 && r.top < innerHeight;
            }),
          { message: `Tab press ${i + 1}`, timeout: 5000 },
        )
        .toBe(true);
    }
  });
}

for (const [width, height] of [[1025, 768], [1180, 820], [1366, 768], [1440, 900], [1920, 1080]]) {
  test(`the character's picture leaves the text free at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openHome(page);
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const name = await box(".landing-intro h1");
    const middle = width / 2;
    // The ears reach 0.277 of the stage's height from the middle
    expect(name.x + name.width).toBeLessThan(middle - 0.277 * Math.min(height, 1080));

    // Scroll until the first card is in the middle of the window
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 60);
        await page.waitForTimeout(120);
        return page.evaluate(() => {
          const r = document.querySelector(".what-content h3")!.getBoundingClientRect();
          return r.height > 0 && r.top < innerHeight * 0.5;
        });
      }, { timeout: 30_000, intervals: [0] })
      .toBe(true);
    await page.waitForTimeout(1200);
    const poster = await box(".character-poster");
    const card = await box(".what-content h3");
    expect(poster.x + poster.width).toBeLessThanOrEqual(card.x);
  });
}

for (const path of ["/", "/projects", "/about"]) {
  test(`nothing lies on top of a link or button on ${path}`, async ({ page }) => {
    // Native scrolling, so each control can be brought straight to the middle
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [820, 1100, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      if (path === "/") await openHome(page);
      else await page.goto(path);
      const covered = await page.evaluate(async () => {
        const found: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("a[href], button")) {
          if (!el.checkVisibility({ opacityProperty: true }) || el.closest("[inert]")) continue;
          el.scrollIntoView({ block: "center", behavior: "instant" });
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const box = el.getBoundingClientRect();
          // The skip link waits above the page until it gets the focus
          if (box.bottom <= 0) continue;
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          if (!el.contains(hit)) found.push(`${el.textContent || el.ariaLabel} is under ${hit?.className}`);
        }
        return found;
      });
      expect(covered, `at ${width}px`).toEqual([]);
    }
  });
}

test("the arrows go through all projects with a mouse", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await page.locator('.header a[href="#work"]').click();
  await expect.poll(() => top(page, "#work"), { timeout: 10_000 }).toBe(0);
  const active = () =>
    page.locator(".carousel-dot").evaluateAll((dots) => dots.findIndex((d) => d.ariaCurrent === "true"));
  const click = async (name: string) => {
    const box = (await page.getByRole("button", { name }).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  for (const slide of [1, 2, 3, 4, 0]) {
    await click("Next project");
    await expect.poll(active, { timeout: 2_000 }).toBe(slide);
    await page.waitForTimeout(550);
  }
  await click("Previous project");
  await expect.poll(active, { timeout: 2_000 }).toBe(4);
  // Quick clicks all count
  for (let i = 0; i < 3; i++) await click("Next project");
  await expect.poll(active, { timeout: 2_000 }).toBe(2);
});

// Building it takes long enough to be felt as a halt in the middle of a scroll
for (const [first, act] of [
  ["the mouse moves, before any scrolling", (page: Page) => page.mouse.move(700, 450)],
  ["the page is scrolled", (page: Page) => page.evaluate(() => window.scrollTo(0, 100))],
] as const) {
  test(`the 3D tech stack is built once ${first}, long before it shows`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openHome(page);
    const canvas = page.locator(".techstack canvas");
    await expect(canvas).toHaveCount(0);
    await act(page);
    await expect(canvas).toBeAttached({ timeout: 20_000 });
    // Hidden for a moment while its light map loads, which reads as 0
    await expect.poll(() => top(page, ".techstack")).toBeGreaterThan(2 * DESKTOP.height);
  });
}

// The sections drift a little against the scroll. When that drift started all at
// once, the text dropped to half the scroll speed and the page seemed to catch
test("the text keeps up with the scroll from About to Work", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await page.mouse.move(700, 450);
  await page.evaluate(() => {
    const names = [".about-me", ".what-box", ".career-container", ".work-container"];
    const tops = () =>
      ["#smooth-content", ...names].map((s) => document.querySelector(s)!.getBoundingClientRect());
    // Text movement against page movement, over stretches of at least 60px
    const slowest: Record<string, number> = {};
    let from = tops();
    const sample = () => {
      const now = tops();
      const moved = from[0].top - now[0].top;
      if (moved >= 60) {
        names.forEach((name, i) => {
          const [a, b] = [from[i + 1], now[i + 1]];
          const onScreen = a.height > 0 && b.height > 0 && b.bottom > 0 && a.top < innerHeight;
          // The opening screen hands over to About with a drift of its own
          if (!onScreen || -from[0].top < innerHeight * 0.6) return;
          slowest[name] = Math.min(slowest[name] ?? 1, (a.top - b.top) / moved);
        });
        from = now;
      }
      requestAnimationFrame(sample);
    };
    sample();
    Object.assign(window, { slowest });
  });
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 50);
      return top(page, "#work");
    }, { timeout: 30_000, intervals: [60] })
    .toBeLessThan(0);
  const slowest = await page.evaluate(() => (window as unknown as { slowest: Record<string, number> }).slowest);
  expect(Object.keys(slowest)).toHaveLength(4);
  for (const [name, speed] of Object.entries(slowest)) expect(speed, name).toBeGreaterThan(0.7);
});

test("cards sliding under a resting mouse do not move the page in a narrow window", async ({ page }) => {
  await page.setViewportSize({ width: 424, height: 725 });
  await openHome(page);
  await page.mouse.move(212, 360);
  const section = page.locator(".whatIDO");
  const height = () => section.evaluate((el) => (el as HTMLElement).offsetHeight);
  const resting = await height();
  const heights = new Set<number>();
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 50);
      heights.add(await height());
      return section.evaluate((el) => el.getBoundingClientRect().bottom);
    }, { timeout: 30_000, intervals: [100] })
    .toBeLessThan(300);
  expect([...heights]).toEqual([resting]);

  // The mouse itself still opens a card
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, -50);
      return top(page, ".what-content");
    }, { timeout: 15_000, intervals: [100] })
    .toBeGreaterThan(50);
  await page.waitForTimeout(2500);
  const card = (await page.locator(".what-content").first().boundingBox())!;
  await page.mouse.move(card.x + card.width / 2, card.y + 40, { steps: 5 });
  await expect.poll(height).toBeGreaterThan(resting + 20);
});

test("a missing 3D part leaves the page usable", async ({ page }) => {
  await page.route(/\/assets\/(Scene|three)-|\.glb/, (route) => route.abort());
  await openHome(page, "/?debug&tier=3d");
  await expect(page.locator(".character-poster")).toBeVisible();
  await expect(page.locator("#work")).toBeAttached();
});

test("the footer year can change without breaking a prerendered page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2099-01-02"));
  await page.goto("/projects");
  await expect(page.locator(".contact-year")).toHaveText(/2099/);
  expect(errors).toEqual([]);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  for (const path of PAGES) {
    test(`${path} can be read`, async ({ page }) => {
      await page.goto(path);
      // Not just present: the home page's text used to be there but 1px wide
      const heading = await page.locator("h1").first().boundingBox();
      expect(heading?.width).toBeGreaterThan(150);
    });
  }
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } });
  test("there is no stray cursor dot", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.locator(".cursor-main")).toBeAttached();
    await expect(page.locator(".cursor-main")).toBeHidden();
  });
});
