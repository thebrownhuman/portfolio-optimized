import "@fontsource/baloo-2/latin-500.css";
import "@fontsource/baloo-2/latin-600.css";
import "@fontsource/baloo-2/latin-700.css";
import "@fontsource/baloo-2/latin-800.css";
import "./style.css";
import "./land";
import { UI } from "./ui";

// The page and the text résumé work straight away; the 3D part is big and arrives after them
const ui = new UI();
import("./game")
  .then(({ startGame }) => startGame(ui))
  .catch((error) => {
    console.error(error);
    ui.failed();
  });
