// Every fact shown in the game and in the résumé panel. Source: the live site
// (public/llms.txt, Career.tsx, About.tsx, src/data/projects.json).
import type { IconName } from "./icons";

export const person = {
  name: "Shivansh Mishra",
  role: "Software Engineer",
  company: "GE HealthCare",
  place: "Bengaluru, India",
  email: "thebrownhuman@gmail.com",
  site: "https://shivanshmishra.com",
  about:
    "Software Engineer at GE HealthCare with a passion for building tools that automate and " +
    "streamline complex processes. Skilled in Python, JavaScript, Java and React, with " +
    "experience spanning network automation, RPA development and full-stack web applications. " +
    "Certified in AWS.",
  education: {
    degree: "BTech in Computer Science",
    school: "Kalinga Institute of Industrial Technology (KIIT)",
  },
};

export interface Job {
  id: string;
  when: string;
  role: string;
  company: string;
  text: string;
}

export const jobs: Job[] = [
  {
    id: "highradius",
    when: "2022",
    role: "ARPA Intern",
    company: "HighRadius",
    text:
      "Built Java automation agents for portal logins, receipt downloading and business " +
      "process optimization. Built a B2B invoice management web app with React and Express.",
  },
  {
    id: "ge-intern",
    when: "2022",
    role: "Software Engineer Intern",
    company: "GE HealthCare",
    text:
      "Built a Python Network Health Check tool that collects configuration backups, equipment " +
      "status and health information. Used FMEA to improve reliability.",
  },
  {
    id: "ge",
    when: "Now",
    role: "Software Engineer",
    company: "GE HealthCare",
    text:
      "Builds and maintains automation tools and software for healthcare infrastructure, " +
      "working on network reliability and operational efficiency.",
  },
];

export interface Project {
  slug: string;
  title: string;
  category: string;
  tools: string;
  image: string;
}

export const projects: Project[] = [
  { slug: "solid-starters", title: "Solid Starters", category: "Low-code platform", tools: "Angular, Next.js, NestJS, MongoDB", image: "Solidx" },
  { slug: "radix", title: "Radix", category: "E-commerce", tools: "Angular, Next.js, NestJS, CMS", image: "radix" },
  { slug: "bond-cancellation", title: "Bond Cancellation", category: "Import-export automation", tools: "Angular, Next.js, NestJS, Workflows", image: "bond" },
  { slug: "sapphire", title: "Sapphire", category: "CRM platform", tools: "AngularJS, NestJS, PostgreSQL", image: "sapphire" },
  { slug: "mpro", title: "Mpro", category: "Insurance platform", tools: "React.js, Node.js, Microservices", image: "Maxlife" },
];

export const projectUrl = (p: Project) => `${person.site}/projects/${p.slug}`;

export const skills = [
  "Python", "JavaScript", "Java", "React", "TypeScript",
  "Node.js", "Next.js", "MongoDB", "MySQL", "Express", "AWS",
];

export interface Link {
  id: IconName;
  label: string;
  handle: string;
  url: string;
}

export const links: Link[] = [
  { id: "email", label: "Email", handle: person.email, url: `mailto:${person.email}` },
  { id: "github", label: "GitHub", handle: "thebrownhuman", url: "https://github.com/thebrownhuman" },
  { id: "linkedin", label: "LinkedIn", handle: "shivanshmishra-dev", url: "https://www.linkedin.com/in/shivanshmishra-dev/" },
  { id: "x", label: "X", handle: "@thebrownhuman", url: "https://x.com/thebrownhuman" },
  { id: "instagram", label: "Instagram", handle: "@thebrownhuman", url: "https://www.instagram.com/thebrownhuman/" },
];
