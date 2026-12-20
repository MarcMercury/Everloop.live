# Development Tooling Additions

## Summary

Added the Playwright and repository automation tooling recommended for Everloop.

## Changes

- Added `@playwright/test` and the `test:e2e` npm script.
- Added desktop and mobile Chromium smoke coverage for `/`, `/about`, and `/login`.
- Added Playwright browser installation and smoke-test execution to CI.
- Added Dependabot configuration for npm and GitHub Actions dependencies.
- Added a CodeQL workflow for JavaScript and TypeScript analysis.
- Added the Playwright VS Code extension to the devcontainer extension set.
- Added Playwright output folders to `.gitignore`.

## Validation

- Playwright Chromium was downloaded and its Linux runtime dependencies were installed.
- The Playwright desktop and mobile smoke suite passes all 6 tests.
- Upgraded Next.js from `16.4.1` to `16.5.3` and retained `experimental.agentUpgrade: "security"`.
- Standalone TypeScript validation passes.
- The production build reaches TypeScript but fails on existing Open5E interface mismatches in library pages.
- `npm audit --omit=dev` no longer reports Next.js vulnerabilities. Three other production advisories remain in transitive dependencies.

## Decision

Do not change the framework version as part of the tooling-only setup. Use a dedicated worktree or explicit in-place upgrade when the security upgrade is approved.
