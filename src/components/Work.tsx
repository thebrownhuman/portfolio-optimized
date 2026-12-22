import { useState } from "react";
import "./styles/Work.css";
import WorkImage from "./WorkImage";
import { MdArrowBack, MdArrowForward } from "react-icons/md";
// Shared with scripts/build-projects.mjs, which prerenders /projects pages from it
import projects from "../data/projects.json";


const Work = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  // No lock while a slide moves: the CSS transition turns towards the new slide,
  // and quick clicks all count
  const move = (step: number) =>
    setCurrentIndex((index) => (index + step + projects.length) % projects.length);

  return (
    <div className="work-section" id="work">
      <div className="work-container section-container">
        <h2>
          My <span>Work</span>
        </h2>

        <div className="carousel-wrapper" role="region" aria-roledescription="carousel" aria-label="Projects">
          {/* Navigation Arrows */}
          <button
            className="carousel-arrow carousel-arrow-left"
            onClick={() => move(-1)}
            aria-label="Previous project"
            data-cursor="disable"
          >
            <MdArrowBack />
          </button>
          <button
            className="carousel-arrow carousel-arrow-right"
            onClick={() => move(1)}
            aria-label="Next project"
            data-cursor="disable"
          >
            <MdArrowForward />
          </button>

          {/* Slides */}
          <div className="carousel-track-container">
            <div
              className="carousel-track"
              style={{
                transform: `translateX(-${currentIndex * 100}%)`,
              }}
            >
              {projects.map((project, index) => (
                <div
                  className="carousel-slide"
                  key={index}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} of ${projects.length}`}
                  aria-hidden={index !== currentIndex}
                  // Off-screen slides leave the tab order (React 18 has no typed inert prop)
                  {...(index !== currentIndex ? { inert: "" } : {})}
                >
                  <div className="carousel-content">
                    <div className="carousel-info">
                      <div className="carousel-number">
                        <div className="carousel-index">0{index + 1}</div>
                      </div>
                      <div className="carousel-details">
                        <h3>{project.title}</h3>
                        <p className="carousel-category">
                          {project.category}
                        </p>
                        <div className="carousel-tools">
                          <span className="tools-label">Tools & Features</span>
                          <p>{project.tools}</p>
                        </div>
                      </div>
                    </div>
                    <div className="carousel-image-wrapper">
                      <WorkImage image={project.image} alt={project.title} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="sr-only" aria-live="polite" aria-atomic="true">
            Project {currentIndex + 1} of {projects.length}: {projects[currentIndex].title}
          </p>

          {/* Dot Indicators */}
          <div className="carousel-dots">
            {projects.map((_, index) => (
              <button
                key={index}
                className={`carousel-dot ${index === currentIndex ? "carousel-dot-active" : ""
                  }`}
                onClick={() => setCurrentIndex(index)}
                aria-label={`Go to project ${index + 1}`}
                aria-current={index === currentIndex ? "true" : undefined}
                data-cursor="disable"
              />
            ))}
          </div>
        </div>

        <a href="/projects" className="work-all-link" data-cursor="disable">
          See all projects <MdArrowForward aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};

export default Work;
