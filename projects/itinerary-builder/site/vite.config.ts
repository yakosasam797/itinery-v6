import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { proposalLApi } from "./proposal-l-api.ts";
import { pdfRenderApi } from "./pdf/dev-renderer.ts";
import { fileURLToPath, URL } from "node:url";
import { existsSync } from "node:fs";

const localBrandFonts = [
  "ClashDisplay-Medium", "ClashDisplay-Semibold", "Satoshi-Regular", "Satoshi-Medium", "Satoshi-Bold",
].every((name) => existsSync(new URL(`./public/fonts/${name}.woff2`, import.meta.url)));

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), proposalLApi(), pdfRenderApi()],
  base: process.env.DOCS_BASE || "/",
  define: { "import.meta.env.VITE_LOCAL_CUSTOMER_FONTS": JSON.stringify(localBrandFonts) },
  resolve: { dedupe: ["react", "react-dom"] },
  server: { fs: { allow: [fileURLToPath(new URL("../../..", import.meta.url))] } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        docs: fileURLToPath(new URL("index.html", import.meta.url)),
        proposal: fileURLToPath(new URL("proposal.html", import.meta.url)),
        pricing: fileURLToPath(new URL("pricing.html", import.meta.url)),
      },
    },
  },
});
