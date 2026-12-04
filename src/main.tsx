import React from "react";
import ReactDOM from "react-dom/client";
import "./theme/tokens.css";
import "./theme/components.css";
import App from "./App";
import { api } from "./api";

// The browser view can be installed as an app and opened while Hopper is closed.
if (api.host === "browser" && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
