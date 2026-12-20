import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const jsdom = {
  environment: "jsdom",
  setupFiles: ["src/test-setup.ts"],
};
const vendorTests = "src/vendors-*.test.tsx";

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    projects: [
      {
        // Supply and proposal models run without a DOM.
        extends: true,
        test: { name: "v4g", environment: "node", include: ["site/src/proposal/v4g/**/*.test.ts", "site/src/proposal/v4g-ui/**/*.test.ts", "site/src/proposal/v4h/**/*.test.ts", "site/src/proposal/v4j/**/*.test.ts", "site/src/proposal/v4k/**/*.test.ts", "site/src/proposal/v4l/**/*.test.ts", "site/src/proposal/v4m/**/*.test.ts", "site/src/proposal/v4o/**/*.test.ts", "site/src/proposal/v4p/**/*.test.ts", "site/src/proposal/v4q/**/*.test.ts", "site/src/proposal/v4r/**/*.test.ts", "site/src/proposal/v4s/**/*.test.ts", "site/src/proposal/route-first/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          ...jsdom,
          name: "itinerary",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: [...configDefaults.exclude, vendorTests],
          server: { deps: { inline: ["@paryatech/ui", "radix-ui", /@radix-ui/] } },
        },
      },
      {
        extends: true,
        resolve: { dedupe: ["react", "react-dom"] },
        test: {
          ...jsdom,
          name: "vendors",
          include: [vendorTests],
          // Bundle the file-linked DS with the renderer so its CommonJS
          // dependencies and Testing Library use the same React instance.
          deps: {
            optimizer: {
              client: {
                enabled: true,
                include: [
                  "@paryatech/ui",
                  "@testing-library/react",
                  "react",
                  "react/jsx-runtime",
                  "react/jsx-dev-runtime",
                  "react-dom",
                  "react-dom/client",
                ],
              },
            },
          },
        },
      },
    ],
  },
});
