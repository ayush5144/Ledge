import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

async function start() {
  // Outside the desktop app (plain browser during development), use an in-memory backend.
  if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
    const { installMockBackend } = await import("./dev/mockBackend");
    installMockBackend();
  }
  if (import.meta.env.DEV) {
    // Lets the development self-test bridge (src-tauri/src/devbridge.rs) drive the app.
    const { useStore } = await import("./store");
    (window as unknown as { __ledge: typeof useStore }).__ledge = useStore;
    (window as unknown as { __ledgeSampleVault: string }).__ledgeSampleVault = __SAMPLE_VAULT__;
    const { editorBridge } = await import("./store");
    (window as unknown as { __ledgeFlush: () => Promise<void> }).__ledgeFlush = editorBridge.flush;
  }
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

start();
