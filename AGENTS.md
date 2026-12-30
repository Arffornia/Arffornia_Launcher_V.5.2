# AGENTS.md

Guide for AI agents and newcomers working on the Arffornia launcher.

## Purpose

Electron desktop launcher for the Arffornia Minecraft server: Microsoft login (msmc), Java 21 install
(Nexus_Java), NeoForge installer download, modpack sync (Nexus_Mods), game start (minecraft-launcher-core,
"MCLC"), plus website data (shop, podium, highlights), server status and a Modrinth shader browser.

## Repo map

| Path | What |
|---|---|
| `src/main/index.js` | App entry: window creation, auto-updater, handler registration, exports `logger`, `addNotification`, `getMainWindow` |
| `src/main/ipcHandlers/*.js` | `ipcMain.handle` registrations, one file per area |
| `src/main/minecraftManager.js` | Launch flow: auth, Java, NeoForge, mods, MCLC. `installOnly` runs it without starting the game |
| `src/main/installState.js`, `serverClosed.js` | What is left to install (Home button while the server is closed); last server check before the game starts |
| `src/main/msAuthManager.js`, `user.js` | Microsoft auth and in-memory user state |
| `src/main/secretStore.js`, `quitAfterSaves.js` | Saved Microsoft session, encrypted with Electron's async `safeStorage`; closing waits up to 3 s for a save |
| `src/main/shaderManager.js` | Shaderpacks dir, `iris.properties`, shader metadata cache |
| `src/main/neoforgeDownloader.js` | NeoForge installer download |
| `src/main/crashReport.js` | Crash detection on game exit (exit code, new `crash-reports/` file), redacted crash file + end of `latest.log`, sent to `POST /api/crash-reports` of the environment's website (docs#65); dialog `CrashReportModal.vue` |
| `src/main/dataDirCheck.js` | First thing after the folder migration: says in a dialog that the data folder is refused or the disk full, then quits (texts in `src/shared/startupProblem.json`: no renderer yet) |
| `src/main/packSync.js`, `netRetry.js` | Pack fetch + sync with retries and the verified pack cache; retry/backoff and failure description |
| `src/main/packChoice.js` | Which pack the environment installs, from Provisioning `config/packs.json` |
| `src/main/progressManager.js` | Weighted global progress sent to the renderer (`globalProgress`) |
| `src/main/launcherSettings.js` | Versions, endpoints, directories |
| `src/preload/index.js` | `contextBridge` API exposed as `window.api` |
| `src/renderer/src/` | Vue 3 app: `pages/`, `components/`, `stores/` (Pinia), `js/` (HTTP clients), `i18n/` |
| `resources/` | Icons bundled with the app |
| `package.json#build` | electron-builder config, the live one (electron-builder ignores a config file when this key exists) |
| `electron-builder.beta.cjs`, `src/shared/channel.js` | "Arffornia Launcher Beta" (spec 016): beta app id, data folder `beta/`, `beta` update channel; built by `beta.yml` |
| `.github/workflows/` | `ci.yml` (PR checks), `release.yml` (tag -> installers), `beta.yml` (rolling `beta` pre-release + PR artifacts), `security.yml` (Trivy), `windows-first-run.yml` (manual: installed app up to the game on Windows) |

## Commands

```bash
npm ci            # install (postinstall runs electron-builder install-app-deps)
make check        # lint + format check + arch + tests + build; must pass before a PR
make lint         # eslint . (read-only); npm run lint:fix to autofix
make test         # unit tests (Vitest, test/unit/)
make build        # electron-vite build -> out/
make e2e          # Playwright E2E on out/ (xvfb-run -a make e2e when headless)
make fmt          # prettier --write .
npm run dev       # run the app (needs a display)
```

Typecheck: **N/A**. The launcher is plain JavaScript (ESM) with no TypeScript or `checkJs`.
Whether to adopt `// @ts-check` + JSDoc or migrate to TypeScript is an open decision for the owner.

## Conventions

- ESLint 9 flat config (`eslint.config.cjs`), Prettier (`.prettierrc.yaml`: single quotes, no
  semicolons, width 100). `*.mjs` is gitignored, so configs use `.cjs`.
- Main process logs go through the NexusLogger instance exported by `src/main/index.js`
  (`logger.info(message)` takes a single string argument). Renderer logs go through `window.api.logger`.
- Renderer talks to main only through `window.api` (preload). Add a named function there, never a
  generic channel.
- Branches `fix/<slug>`, `security/<slug>`, `test/<slug>`, `ci/<slug>`, `docs/<slug>`, `chore/<slug>`.
  Conventional Commits. One PR per issue, `Closes #n`.

## Hard rules

- English for code, comments, docs, commits, issues and PRs.
- Player-facing text goes through vue-i18n with `en` and `fr` (`src/renderer/src/i18n/locales/`).
  Never hardcode user-visible strings.
- Never replace the owner's libraries (`@arffornia/nexus_java`, `nexus_logger`, `nexus_saver`,
  `nexus_mods`) with third-party ones. Improve them in their own repos.
- Never commit secrets, tokens or real account data (also not in test fixtures or logs).
- Behaviour changes need an issue. Design decisions belong to the owner (label `needs-decision`).
- Security fixes for unfixed weaknesses: neutral issue/PR wording, no exploit details.
- Agents may merge their own PR after green CI and an `/arffornia:review` stamp (owner decision 2026-11-07, docs/decisions/log.md). Tags, releases and production changes are the owner's.
- Owner decisions: docs/decisions/log.md in Arffornia/docs.

## Testing strategy

- Unit: Vitest. Main-process modules in the `node` environment with `vi.mock('electron')`; renderer
  stores and components with `happy-dom`. Tests must run offline (mock HTTP).
- E2E: Playwright for Electron (`test/e2e/`, `playwright.config.cjs`) on the built app under
  `xvfb-run`. Every remote endpoint is mocked with page-level routes (`test/e2e/fixtures.cjs`);
  an unmocked remote request fails the boot test. The app runs with `XDG_DATA_HOME` and
  `LOCALAPPDATA` set to a temp directory.
  `test/e2e/mainProcessMocks.cjs` is preloaded into the main process (`launchApp(dir, { mockMainProcess,
  networkDown })` in `test/e2e/launch.cjs`): it fakes the Microsoft login and can make every DNS lookup
  fail, to check the network-down message. `E2E_SCREENSHOT_DIR=<dir>` saves screenshots of the main screens.
  Never real Microsoft credentials in CI.
- Windows: `windows-first-run.yml` (manual trigger) installs the real installer on a GitHub runner and goes
  up to the game's title screen with a simulated Microsoft account (`test/windows/`). Run it before a release.
- Real launch smoke: `make smoke` (`tools/launch-smoke.sh`, `test/smoke/`) runs `launchMC()` against
  the Test slot with an offline profile, a temporary data root and a private Xvfb, until the game
  log reaches the title screen. Several GB, never in CI; run it before handing a launch change to
  the owner. `SMOKE_DNS_FAULT_MS=5000` fails every DNS lookup for 5 s to check the retries.
  `SMOKE_FORCE_CRASH=1` then forces a vanilla F3+C crash (needs `xdotool`) and checks the crash
  dialog is offered; add `SMOKE_CRASH_SITE_TOKEN=<Sanctum token>` to also send the report.

## Gotchas

- Game and Java directories are absolute, under a per-user data root (`src/main/dataDir.js`):
  `%LOCALAPPDATA%\Arffornia`, `~/Library/Application Support/Arffornia`, `~/.local/share/arffornia`.
  `src/main/singleInstance.js` then `src/main/migrateDataDirs.js` and `src/main/dataDirCheck.js` must stay the first imports of
  `src/main/index.js`: a second launcher stops there, then an older working-directory install is moved
  before the logger and Nexus_Saver open files.
- Main modules that run at import must not read `logger` eagerly: `src/main/index.js` defines it
  after its imports are evaluated (circular import). Read it inside functions.
- Several main modules have side effects at import (`shaderManager` creates directories, Nexus_Saver
  creates its file, `minecraftManager` registers `is-game-running`). Modules import `'.'`
  (`src/main/index.js`) back, which creates circular imports: mock `'.'` in unit tests.
- The renderer imports `src/main/launcherSettings.js` directly (bundled twice).
- `src/renderer/src/vendor/progression-graph/` is a copy of the website's progression viewer (Paliers
  page). Never edit it here: change Arffornia_Website, then `tools/sync-progression-graph.sh`.
- Colours: `assets/site/` is a copy of the website's palette and styles (`tools/sync-site-theme.sh`, never edit it here);
  the launcher's own theme colours are named in `assets/launcher-theme.css`. No other stylesheet holds a `[data-theme]`
  colour. `test/e2e/contrast.spec.cjs` measures every page in both themes: add new pages to its list.
- MCLC `debug` events contain the full launch command line.
- The pack comes from `Arffornia_Provisioning`'s mutable `main` on raw.githubusercontent. `config/packs.json` there says which
  folder each environment installs (`launcher` = the full pack, `demo-launcher` = the small one); `src/main/packChoice.js` reads it
  at every launch, so changing pack needs no launcher release. No file or no entry means `launcher`; an invalid file stops the launch.
- After a clean sync, `packSync` deletes the files of the previous sync that the pack no longer has. Player files are never in that list.
- Electron 46 removes `safeStorage.decryptString`, the only way to open a KDE session saved by launcher 0.1.19 or older
  ([electron#55760](https://github.com/electron/electron/issues/55760)). Ship a release with `secretStore.js`'s fallback, and give
  players time to open it once, before moving to Electron 46.
- The Nexus libraries come from the public npm registry, not from git.
  `patches/@arffornia+nexus_java+1.0.5.patch` carries fixes from Nexus_Java (main and its PR #29) until 1.0.6 is
  published: update the dependency, then delete the patch and `test/unit/nexusJavaPatch.test.js`.
- Network calls of the launch go through `withNetRetry` (`src/main/netRetry.js`): 4 tries, ~10 s.
  Nexus_Mods' own retry skips `ENOTFOUND`, so `src/main/packSync.js` retries its failed files as
  a whole. After a clean sync, `packSync` saves the verified file list in
  `<game>/.arffornia/verified-pack.json`; the header of `packSync.js` says when it is used offline.

## AI harness (agent-kit v2)
- `.claude/settings.json` (agent-kit plugin: hooks for fmt, `make check` and the end-of-task review gate; deny rules; sandbox), `.claude/rules/vue-electron.md`. Harness friction or corrections → `/arffornia:harness-feedback`.
- `REVIEW.md` + `risk.yml` drive the depth of the end-of-task review (`/arffornia:review`, in the session; no AI review in CI); `GOLDEN_PRINCIPLES.md`; `PROGRESS.md` is the session handoff.
- `make arch` (part of `make check`): dependency-cruiser process boundaries (`.dependency-cruiser.cjs`) and
  `tools/check-preload-exposure.mjs`. Existing debt is in `.dependency-cruiser-known-violations.json` and
  `tools/preload-exposure-known.json`; both may only shrink.

## Related repos

- `Arffornia/Arffornia_Website`: the API the launcher reads (`/api/...`).
- `Arffornia/Arffornia_Provisioning`: modpack manifest and files.
- `Arffornia/Nexus_Java`, `Nexus_Logger`, `Nexus_Saver`, `Nexus_Mods`: owner libraries used here.
