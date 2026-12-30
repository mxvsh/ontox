# ontox

Turn a folder of YAML into a website for exploring your ontology: pages, tables, diagrams and source, all from one definition of each concept.

```bash
npx @ontox/cli init my-ontology
npx @ontox/cli dev my-ontology
```

Needs Node 22 or newer. To type `ontox` instead of `npx @ontox/cli`, install it with `npm install -g @ontox/cli`.

![A map of a booking business, with the path from Payment to Practitioner highlighted](https://cdn.jsdelivr.net/gh/mxvsh/ontox@main/docs/map.png)

- **One definition each.** Links in the other direction, sections and diagrams are worked out for you.
- **Your structure.** Keep your folders, add your own fields and kinds, and arrange the sidebar as you like.
- **Trace how things connect.** Pick two concepts and see the path between them.
- **Host it anywhere.** The result is a folder of static files.

![The Booking entity open beside the list of entities, showing its relations](https://cdn.jsdelivr.net/gh/mxvsh/ontox@main/docs/entity.png)

## Commands

| Command                            | What it does                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `ontox init [folder]`              | Copies a small example to start from                                                                        |
| `ontox dev [folder]`               | Serves the site locally and reloads as you edit. `--port`, `--open`                                         |
| `ontox check [folder]`             | Finds broken links, duplicates and missing definitions. Fails on errors, or on warnings too with `--strict` |
| `ontox build [folder]`             | Writes a static site to `dist`, or to `--out <folder>`                                                      |
| `ontox publish <version> [folder]` | Saves the current state for the site's version picker                                                       |
| `ontox skill`                      | Prints the YAML format, for you or a coding agent                                                           |

## With a coding agent

Install the skill, and Claude Code, Codex, Cursor and others know the format and how to check their work:

```bash
npx skills add mxvsh/ontox
```

Then ask for something like "describe our billing domain as an ontology with ontox".

Without the skill, tell your agent to run `npx @ontox/cli skill`, which prints the same guide for the version you have. Folders made with `ontox init` include an `AGENTS.md` that says so.

## Writing definitions

```yaml
# scheduling/booking.yml
name: Booking
definition: A reserved time for a customer to receive a service.
status: approved
aliases: [Appointment]
extends: Reservation

attributes:
  startsAt: { type: datetime, required: true }
  notes: { type: text, sensitive: true }

relations:
  - reserves: Service
    cardinality: many-to-one
  - madeBy: Customer

rules:
  - A booking cannot start in the past.

questions:
  - Can one booking cover two services?

examples:
  - { startsAt: 2027-01-12T10:00, notes: First visit }
```

Only `name` is needed, or just a `definition` in a file with a good name. Refer to other definitions by name, alias or ID, in any casing.

**Your own fields are welcome.** They show up in the site, and a field that names another definition becomes a link:

```yaml
kind: regulation
name: Privacy law
appliesTo: [Customer, Booking]
```

**Several definitions in one file** work as a list, or under the name of a kind:

```yaml
terms:
  No-show: A customer who doesn't arrive and didn't cancel.
  Walk-in: A customer who arrives without a booking.
```

**Relationships can stand alone**, or define a verb for everywhere it is used:

```yaml
relationships:
  - { name: requestedThrough, from: Booking, to: Booking site }
  - { name: madeBy, definition: The person accountable for turning up. }
```

## How things get organized

Your files stay where they are. ontox decides what each definition is, in this order:

1. `kind:` in the definition
2. The key it sits under, such as `roles:`
3. A folder or file name, such as `policies/` or `roles.yml`
4. Its shape: `steps` makes a process, `from` and `to` make a relationship
5. Otherwise, an entity

Built-in kinds are `entity`, `role`, `process`, `surface`, `participant`, `policy`, `scenario`, `decision` and `term`. Any other `kind:` creates a new one with its own section.

The domain is `domain:` if you write it, or else the first folder that isn't named after a kind.

YAML files that don't look like definitions are skipped, and so are hidden folders, `node_modules` and `dist`. `ontox check` lists what it skipped.

## Configuration

Optional, in `ontox.config.yml`:

```yaml
title: Bookings
description: How a small clinic takes appointments.

theme:
  accent: "#0e7c66"

kinds:
  regulation: { label: Regulation, icon: shield, hue: 262 }

sidebar:
  - overview
  - explorer
  - map
  - section: Business
    items:
      - { kind: entity, label: Data model, view: table, groupBy: status }
      - { kind: process, label: Journeys }
      - { label: Sensitive data, filter: { sensitive: true }, icon: lock }
  - section: Reference
    items:
      - { page: guide/how-we-model.md }
      - glossary
```

Without `sidebar`, sections follow from what is in the folder. Each item is one of:

| Item                                                       | Shows                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| `overview`, `explorer`, `map`, `relationships`, `glossary` | A built-in page                                          |
| `kind: regulation`                                         | Every definition of a kind                               |
| `filter: { status: draft }`                                | Everything that matches, by any field                    |
| `page: guide/intro.md`                                     | A Markdown file. `[text](Booking)` links to a definition |

`view` can be `list`, `table`, `cards`, `diagram` or `steps`. `groupBy` takes any field.

## Hosting

`ontox build` writes plain files with relative paths. Upload the folder to GitHub Pages, Netlify, Cloudflare Pages, S3 or your own server. It works from a subfolder and needs no redirect rules.

Browsers block pages opened straight from disk from loading data, so to look at a build locally, serve it: `npx serve dist`.

> **A built site contains the text of your YAML files, comments included.** Keep out anything the site's visitors shouldn't read. Files that were skipped aren't included.

## Versions and drafts

`ontox publish v1.0` saves the current sources to `.ontox/versions/v1.0.json`. Commit that file, and every later build offers v1.0 in the version picker.

Visitors can edit the source of a definition in the site. That makes a draft, which stays in their browser. They can review what changed and download the files, but the official version never changes from the site.

## License

Apache 2.0. Diagrams are laid out by [elkjs](https://github.com/kieler/elkjs), which is included unmodified under the [EPL-2.0](https://www.eclipse.org/legal/epl-2.0/).
