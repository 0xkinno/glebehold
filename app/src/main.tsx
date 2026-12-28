import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource/young-serif/latin-400.css";
import "@fontsource/young-serif/latin-ext-400.css";
import "@fontsource-variable/schibsted-grotesk/index.css";
import "@fontsource-variable/martian-mono/index.css";
import "./styles.css";
import { App } from "./App";
import { SessionProvider } from "./lib/session";

// A page left open across a new version asks for files that are gone. Fetch the new version, once.
addEventListener("vite:preloadError", (e) => {
  const last = Number(sessionStorage.getItem("glebehold.reloaded") ?? 0);
  if (Date.now() - last < 20_000) return;
  sessionStorage.setItem("glebehold.reloaded", String(Date.now()));
  e.preventDefault();
  location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
