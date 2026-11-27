# GitHub repositories on Projects

Completed locally on `master` in `/Users/nikms/Documents/projects/portfolio`, based on `bcb5918`. The implementation is in the working tree.

The public GitHub profile reports 63 repositories, and all 63 are linked once on `/projects`. The FastCode and Langmetric cards carry their repository links. The other 61 appear below the case studies in More on GitHub, ordered by latest push. Descriptions and primary languages come from public repository metadata and READMEs, with labels for forks and archived entries. The data is a snapshot dated November 22, 2026. [GitHub repository inventory](https://api.github.com/users/ni-ms/repos?type=owner&per_page=100&sort=full_name)

## Changed files

- `src/content/githubRepositories.ts`, `src/content/realPortfolio.ts`, and `docs/portfolio-content.json`
- `src/pages/ProjectsPage.tsx`, `src/components/ProjectCard.tsx`, and `src/styles/portfolio-grid.css`
- `tests/e2e/portfolio-pages.spec.ts`, `qa/record.mjs`, `qa/README.md`, and `PROGRESS.md`

## Verification

- `npm run typecheck` and `npm run build` passed. Vite reported the existing lazy game chunk size warning.
- `npm test -- --exclude '**/.agent-runs/**'` passed 87 tests. The unfiltered run also discovered two archived suites with missing imports under `.agent-runs`.
- The Playwright portfolio pages, Projects, and motion suites passed 67 checks across four viewports, with nine desktop-only checks skipped on touch viewports. The local verification config used `127.0.0.1:3000` because another local app answered `localhost:3000` over IPv6.
- A separate Chrome check compared all 63 browser-rendered repository URLs with the GitHub API response. Dark and light layouts were inspected at desktop and phone sizes. Captures are in `.agent-runs/projects-github-evidence/`.
- The seven-second [QA recording](../../../qa/recordings/projects-github-repositories.webm) shows the featured card, the repository grid, and both to-do apps.

Next action is owner review of the clip or `/projects` in the local preview. When the public repository inventory changes, refresh `src/content/githubRepositories.ts` from the linked GitHub inventory.
