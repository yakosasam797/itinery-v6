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
