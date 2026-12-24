# Progression graph viewer (vendored)

A copy of `packages/progression-graph/src` from Arffornia/Arffornia_Website: the one renderer of the
progression graph, also used by the website and the in-game screen. Do not edit these files here:
change the website package, then sync.

Source commit: 919f6414f856776284d9cda5891721eb5a4eb805

The light palette of `style.css`, and the rules that use its `--pg-orange-ink`, `--pg-teal-ink` and `--pg-locked-*`
names, are already those of the warm paper theme, taken ahead of the next full sync. So are the words
"goal", "stage" and "Space Elevator" ("objectif", "étape" and "ascenseur spatial" in French) in `i18n.ts`.

```bash
tools/sync-progression-graph.sh ../Arffornia_Website
```

The launcher mounts it from `src/renderer/src/pages/Stages.vue`, styles it with its own tokens in
`src/renderer/src/assets/stages.css`, and loads its data in `src/renderer/src/js/progression.js` (the
launcher's copy of the website's `progression-data.ts` and `progression-icons.ts`).
