// Writes public/sitemap.xml with each page's lastmod = the last commit that
// changed that page's own content files. Runs at the start of `npm run build`.
//
// Needs the full git history. Without it (the Docker build has no .git, a
// shallow checkout dates every file to the newest commit) the committed
// sitemap.xml is kept: its dates can be old, but never falsely fresh.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const SITE = "https://shivanshmishra.com";
const FILE = "public/sitemap.xml";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

let fullHistory = false;
try {
  fullHistory = git("rev-parse", "--is-shallow-repository") === "false";
} catch {
  // no git or no repository
}

if (!fullHistory) {
  console.log("sitemap: no full git history, keeping the committed sitemap.xml");
} else {
  // Content only: styles, scripts and the shared page frame don't count as a
  // change to a page
  const data = "src/data/projects.json";
  const pages = [
    [
      "/",
      "index.html",
      data,
      ...["About", "Career", "Contact", "Landing", "TechStack", "WhatIDo", "Work"].map(
        (name) => `src/components/${name}.tsx`
      ),
    ],
    ["/about", "src/projects/AboutPage.tsx"],
    ["/projects", "src/projects/ProjectsIndex.tsx", data],
    ...JSON.parse(readFileSync(data, "utf8")).map((p) => [
      `/projects/${p.slug}`,
      "src/projects/ProjectDetail.tsx",
      data,
    ]),
  ];

  const urls = pages.map(([path, ...sources]) => {
    // Empty only for a page whose source isn't committed yet
    const date = git("log", "-1", "--format=%cs", "--", ...sources);
    const lastmod = date && `\n    <lastmod>${date}</lastmod>`;
    return `  <url>\n    <loc>${SITE}${path}</loc>${lastmod}\n  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
  if (readFileSync(FILE, "utf8").replace(/\r\n/g, "\n") !== xml) writeFileSync(FILE, xml);
  console.log(`sitemap: ${pages.length} pages, lastmod from git`);
}
