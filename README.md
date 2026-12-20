# V6 Itinerary Builder

V6 source and the shared UI and formatting packages required to run it.
The proposal entry point is shared across versions; V6 uses `version=am`.

## Run locally

Requires Node.js 22.12 or newer and npm.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5194/proposal.html?version=am.
If port 5194 is occupied, stop the other local server or select another port in
`projects/itinerary-builder/package.json`.

## Build and verify

```sh
npm run build
npm run typecheck
npm test
```

`npm install` builds the shared packages. `npm run build` builds them again and
then builds the itinerary library and site. Site output is in
`projects/itinerary-builder/site/dist`. Use `npm run preview` to serve that build.
For local PDF export, install Chromium with `npx playwright install chromium`.

## Source layout

- `projects/itinerary-builder`: complete tracked project source, assets, documentation and tests.
- `packages/ui`: shared design system.
- `packages/format`: shared display formatting.
- `apps/lab/src/topics/itinerary-builder`: location field, stylesheet and photos imported by V6.
- `worker/pdf.js`: shared PDF endpoint contract covered by project tests; deployment is not configured here.
- `tsconfig.base.json`: shared TypeScript configuration.

The earlier proposal versions remain available because V6 shares their modules.
Generated output, local drafts, credentials, dependencies and temporary QA captures
are excluded. This is a source import; it does not copy browser-saved proposals.

## Vercel deployment

Use the repository root as the Vercel project's Root Directory (`.`).
`vercel.json` uses Services mode with one public `itinerary-builder` Vite service.
`packages/ui` and `packages/format` are build-time npm workspace dependencies,
not separately deployed services. No service bindings are needed or declared.

The service installs from the root lockfile, builds the shared packages and
itinerary site, and deploys `projects/itinerary-builder/site/dist`.
The domain root redirects to `/proposal.html?version=am`. All public paths route
to the frontend, and assets/API URLs keep their existing `/` base.

Test Services mode from the repository root:

```sh
npx vercel@latest dev --local
```

The deployed frontend keeps drafts in the visitor's browser. Customer-link
publishing and response collection require the local sharing server and are not
provided by this static deployment. PDF export retains its existing print fallback;
the Cloudflare Worker is not deployed by this configuration. No production storage,
authentication, or private backend has been added. External weather calls remain
browser-to-provider requests and do not use Vercel service bindings.
