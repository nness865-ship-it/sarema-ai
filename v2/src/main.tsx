import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme/theme.css";
import App from "./app/App";
import { AuthProvider } from "./classic/contexts/AuthContext";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
