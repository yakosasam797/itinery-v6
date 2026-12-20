import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@paryatech/ui/fonts.css";
import "@paryatech/ui/styles.css";
import "../vendors/vendors.css";
import "./workbench.css";
import { PricingWorkbench } from "./PricingWorkbench";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PricingWorkbench />
  </StrictMode>,
);
