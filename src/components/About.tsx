import { MdArrowForward } from "react-icons/md";
import "./styles/About.css";

const About = () => {
  return (
    <div className="about-section" id="about">
      <div className="about-me">
        <h2 className="title">About Me</h2>
        <p className="para">
          I'm Shivansh Mishra, a Software Engineer at GE HealthCare in
          Bangalore, with a passion for building tools that automate and
          streamline complex processes. Skilled in
          Python, JavaScript, Java, and React, with experience spanning
          network automation, RPA development, and full-stack web applications.
          Certified in AWS, with a knack for UI design and a continuous
          drive to explore new technologies.
        </p>
        <a className="about-more" href="/about" data-cursor="disable">
          Know more about me <MdArrowForward aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};

export default About;
