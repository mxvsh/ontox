# ontox

Turn a folder of YAML into a website for exploring your ontology.

```bash
npx @ontox/cli init my-ontology   # start from a small example
npx @ontox/cli dev my-ontology    # open the site, reloads as you edit
npx @ontox/cli build my-ontology  # write a static site you can host anywhere
```

![A map of a booking business, with the path from Payment to Practitioner highlighted](docs/map.png)

To teach Claude Code, Codex and other coding agents the format:

```bash
npx skills add mxvsh/ontox
```

The user guide is in [`packages/cli/README.md`](packages/cli/README.md), which is also what npm shows.

## Working on ontox

You need [Bun](https://bun.sh) 1.3 and Node 22 or newer.

```bash
bun install
bun run dev          # the site with examples/bookings
bun run build        # everything, ending with packages/cli/dist
bun run test         # the CLI tests run the built file, so build first
bun run typecheck
bun run lint
```

To work on the site with another ontology, set `ONTOLOGY` to its folder: `ONTOLOGY=~/my-ontology bun run dev`.

| Package             | What it does                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `packages/core`     | Compiles YAML into one ontology object. Runs in Node and in the browser. Only `core/node` touches the disk. |
| `packages/ui`       | The design system: tokens and React components on top of Base UI.                                           |
| `packages/app`      | The website. It reads `ontology.json` and nothing else.                                                     |
| `packages/cli`      | The `ontox` command, and the only package that is published. The others are bundled into it.                |
| `examples/bookings` | The sample. `ontox init` copies it, so it has to stay free of problems.                                     |
| `skills/ontox`      | The guide for coding agents. `npx skills add` installs it, and `ontox skill` prints it.                     |

Good to know:

- **Routes live in the URL hash and asset paths are relative.** That is what lets a built site work on any host and in any subfolder. Keep it that way.
- **Drafts are compiled in the browser** with the same `compile()` the CLI uses, from the sources inside `ontology.json`.
- **Diagrams** are laid out by ELK in `app/src/layout.ts`, which routes every line at right angles. It is larger than the rest of the site, so it loads with the first diagram. Drawing (`diagram.tsx`) and pan and zoom (`viewport.ts`) are our own.
- **A change to the YAML format** also belongs in `skills/ontox/SKILL.md`. Tests compile its examples and check that it names every kind, page, view and icon.
- **A new icon** needs a name in `core/src/icons.ts` and a drawing in `ui/src/icon.tsx`. Types make sure they match.

## Releasing

```bash
cd packages/cli
npm version minor
npm publish          # builds first
```
