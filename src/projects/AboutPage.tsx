import { MdArrowForward, MdArrowOutward } from "react-icons/md";

const jobs = [
  {
    role: "Software Engineer",
    company: "GE HealthCare",
    when: "Now",
    text: "Builds and maintains automation tools and software for healthcare infrastructure, with a focus on network reliability and operational efficiency.",
  },
  {
    role: "Software Engineer Intern",
    company: "GE HealthCare",
    when: "2022",
    text: "Developed a Python-based Network Health Check tool that automates the collection of network configuration backups, equipment status and health information. Implemented FMEA to improve reliability.",
  },
  {
    role: "ARPA Intern",
    company: "HighRadius",
    when: "2022",
    text: "Implemented Java-based automation agents for portal logins, receipt downloading and business process optimization. Built a B2B invoice management web app with React and Express.",
  },
];

const skills = [
  {
    name: "Frontend",
    items: ["React", "JavaScript", "TypeScript", "HTML5", "CSS3", "Tkinter"],
  },
  {
    name: "Backend & automation",
    items: ["Python", "Java", "C++", "SQL", "Node.js", "Express", "Selenium", "AWS"],
  },
];

const profiles = [
  ["GitHub", "https://github.com/thebrownhuman"],
  ["LinkedIn", "https://www.linkedin.com/in/shivanshmishra-dev/"],
  ["Instagram", "https://www.instagram.com/thebrownhuman/"],
  ["X (Twitter)", "https://x.com/thebrownhuman"],
];

// /about: who Shivansh Mishra is, for people and search engines. Every fact here
// is also on the home page or in public/llms.txt
const AboutPage = () => (
  <>
    <section className="pj-hero ab-hero section-container">
      <div className="pj-hero-in">
        <div className="ab-who">
          <img
            className="ab-photo"
            src="/images/shivansh-mishra-450.webp"
            alt="Shivansh Mishra"
            width={450}
            height={450}
          />
          <div>
            <h1 className="ab-name">
              Shivansh <span>Mishra</span>
            </h1>
            <p className="ab-role">Software Engineer at GE HealthCare</p>
          </div>
        </div>
        <p className="ab-lead">
          I build <span>automation tools</span> and <span>web applications</span> with Python,
          JavaScript, Java and React.
        </p>
        <dl className="ab-facts">
          <div>
            <dt>Based in</dt>
            <dd>Bangalore, India</dd>
          </div>
          <div>
            <dt>Studied</dt>
            <dd>Computer Science, KIIT</dd>
          </div>
        </dl>
      </div>
    </section>

    <div className="pd-body ab-body section-container">
      <section className="pd-block" data-reveal>
        <h2 className="pd-label">Work</h2>
        <ul className="ab-jobs">
          {jobs.map((j) => (
            <li key={j.role + j.company}>
              <div className="ab-job-head">
                <h3>{j.role}</h3>
                <p>
                  {j.company} <span aria-hidden="true">/</span> {j.when}
                </p>
              </div>
              <p className="ab-text">{j.text}</p>
            </li>
          ))}
        </ul>
        <a className="pj-cta" href="/projects" data-cursor="disable">
          See the projects <MdArrowForward aria-hidden="true" />
        </a>
      </section>

      <section className="pd-block" data-reveal>
        <h2 className="pd-label">Education</h2>
        <p className="ab-text">
          BTech in Computer Science, Kalinga Institute of Industrial Technology (KIIT).
          Certified in AWS.
        </p>
      </section>

      <section className="pd-block" data-reveal>
        <h2 className="pd-label">Skills</h2>
        <div className="ab-skills">
          {skills.map((s) => (
            <div key={s.name}>
              <h3>{s.name}</h3>
              <ul className="pj-chips">
                {s.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="pd-block" data-reveal>
        <h2 className="pd-label">Profiles</h2>
        <p className="ab-text">Shivansh Mishra is @thebrownhuman on GitHub, Instagram and X.</p>
        <ul className="ab-profiles">
          {profiles.map(([name, href]) => (
            <li key={name}>
              <a
                className="pj-cta"
                href={href}
                target="_blank"
                rel="me noopener noreferrer"
                data-cursor="disable"
              >
                {name} <MdArrowOutward aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  </>
);

export default AboutPage;
