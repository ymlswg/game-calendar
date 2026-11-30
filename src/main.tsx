import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import { LibraryWindow } from "./app/LibraryWindow";
import "./styles/theme.css";
import "./styles/globals.css";
import "./styles/glass.css";
import { invoke } from "@tauri-apps/api/core";

if ("__TAURI_INTERNALS__" in window) {
  const report = (message: string) => { void invoke("startup_diagnostic", { message }).catch(() => {}); };
  window.addEventListener("error", event => report(event.message));
  window.addEventListener("unhandledrejection", event => report(String(event.reason)));
  report("entry loaded");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {new URLSearchParams(location.search).get("panel") === "library" ? <LibraryWindow /> : <App />}
  </React.StrictMode>
);
