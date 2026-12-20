import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"] },
    cssCodeSplit: false,
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      external: (id) =>
        id === "react" || id === "react-dom" || id.startsWith("react/") || id.startsWith("react-dom/") ||
        id === "radix-ui" || id.startsWith("@tanstack/") || id.startsWith("@radix-ui/") || id === "@paryatech/format" || id.endsWith(".css"),
      output: { banner: (chunk) => (chunk.fileName.endsWith(".js") ? "\"use client\";" : ""), preserveModules: true, preserveModulesRoot: "src", entryFileNames: "[name].js", assetFileNames: "assets/[name][extname]" },
    },
  },
  resolve: {
    alias: { "@paryatech/format": fileURLToPath(new URL("../format/src/index.ts", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
