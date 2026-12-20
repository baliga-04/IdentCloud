import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "../app/globals.css";
import Home from "../app/page";

const root = document.getElementById("root")!;
if (root.hasChildNodes()) hydrateRoot(root, <Home />);
else createRoot(root).render(<Home />);
