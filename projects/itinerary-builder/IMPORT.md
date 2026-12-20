# Itinerary builder import

- Source: https://github.com/yakosasam797/proposal-module-new-direction
- Source branch: `main`
- Source commit: `36780bdafb1d4e2be516e4af5f1a6e69ac67a99a`
- Imported: 2026-11-04
- Destination: `projects/itinerary-builder` on `yakshit/itinerary-builder` in the Paryatech Design System v2 repository.

The source files are preserved as an independent project, including its component library, proposal studio, assets, tests and npm lockfile. The source `.env.example` is omitted; the optional documentation settings are already described in README.md. Imported QA screenshots are kept locally in `.shots/itinerary-builder/imported/` under the parent repository's capture policy; historical documentation still names their original `design/qa/` paths. Its nested GitHub workflows are retained as source references and do not run as repository workflows.

Install this project's dependencies using `npm --prefix projects/itinerary-builder ci` from the repository root. Use `pnpm dev` and the existing Lab routes `/lab/t/itinerary-builder/J`, `/K` and `/L` for review with the bottom variation controls. The Studio build now includes the isolated application under `/itinerary/`. `pnpm dev:itinerary`, `pnpm build:itinerary` and `pnpm check:itinerary` remain available for source development and validation.

The 2026-11-04 integration retains J/K/L as Lab variations, removes A–I from exposed navigation and replaces their custom frame with the shared Paryatech shell. Historical implementation files remain where the retained workflows depend on them. Their deeper controls and fixture persistence remain imported code; the Lab adapter documents that migration gap and blocks unsupported access modes.

The source repository's README and AGENTS describe the imported library. They apply inside this project; the parent repository's contributor contract still governs changes to the shared design system. This import does not promote components or declare a design direction approved.
