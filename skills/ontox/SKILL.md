---

name: ontox
description: Write, edit and check ontologies for ontox, the CLI that turns a folder of YAML into a website for exploring a domain model. Use when a project has an ontox.config.yml or a .ontox folder, when the user mentions ontox, or when they want to define entities, relationships, roles, processes, policies or a glossary as YAML and browse them as a site.
---

# ontox

ontox reads a folder of YAML and builds a site with pages, tables, diagrams and source. Each concept is defined once. Links in the other direction, sections and diagrams are worked out from that.

## Workflow

1. **Look first.** Read `ontox.config.yml` if there is one, and a few existing files. Follow their naming, folders and level of detail.
2. **Write or edit** definitions in the format below.
3. **Run `npx @ontox/cli check <folder>`** after every change. It prints file, line and reason. Fix every error. Fix warnings too, unless the user wants to leave a gap.
4. **To show the result**, run `npx @ontox/cli dev <folder>` (port 4400, reloads on save). It keeps running, so start it in the background.

To start from nothing: `npx @ontox/cli init <folder>` copies a complete example. Replace its content, don't add to it.

Only run `npx @ontox/cli publish <version>` when the user asks for a version. It saves a permanent snapshot in `.ontox/versions/`, which is meant to be committed. Never edit those files.

## A definition

```yaml
# scheduling/booking.yml
name: Booking
definition: A reserved time for a customer to receive a service.
status: approved
aliases: [Appointment]
extends: Reservation

attributes:
  startsAt: { type: datetime, required: true }
  notes: { type: text, sensitive: true, notes: May include health details. }

relations:
  - reserves: Service
    cardinality: many-to-one
    definition: The service the customer will receive.
  - madeBy: Customer

rules:
  - A booking cannot start in the past.

questions:
  - Can one booking cover two services?

examples:
  - { startsAt: 2027-01-12T10:00, notes: First visit }
```

| Key                  | Value                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`               | Required in practice. Without it, the file name is used                                                                                          |
| `definition`         | One or two plain sentences. `check` warns when it is missing                                                                                     |
| `kind`               | See below. Usually not needed                                                                                                                    |
| `id`                 | Only to keep an ID stable after a rename. IDs look like `entity/booking`                                                                         |
| `domain`             | Only when the folder doesn't already say it                                                                                                      |
| `status`             | Free text. `approved`, `accepted`, `passing`, `draft`, `proposed`, `open`, `deprecated` and `rejected` get a colour                              |
| `aliases`, `tags`    | Lists of text                                                                                                                                    |
| `extends`            | One or more supertypes. Attributes and relations are inherited, so don't repeat them                                                             |
| `attributes`         | Map of name to a type (`email: string`) or to `{ type, required, sensitive, notes }` plus anything else                                          |
| `relations`          | List. The first key is the verb, its value the target or a list of targets. Also takes `cardinality`, `definition`, `owner`, `rules`, `examples` |
| `steps`              | For processes. List of text, or of `{ name, description, … }` where other keys can name definitions                                              |
| `rules`, `questions` | Lists of sentences                                                                                                                               |
| `examples`           | List of records                                                                                                                                  |
| anything else        | Kept and shown. If the value names another definition, it becomes a link                                                                         |

## References

Refer to a definition by name, alias or ID, in any casing: `Booking`, `appointment`, `entity/booking`.

- `relations`, `extends`, `from` and `to` **must** resolve. A miss is an error.
- Custom fields and step keys link when they match, and stay plain text when they don't.
- When two kinds share a name, use the ID: `role/customer`.

Write a relation on one side only. The other side shows it as incoming.

## Kinds

Decided in this order: `kind:`, then the key it sits under (`roles:`), then a folder or file name (`policies/`, `roles.yml`), then its shape (`steps` is a process, `from` with `to` is a relationship), otherwise `entity`.

| Kind          | For                                                  | Also recognized as       |
| ------------- | ---------------------------------------------------- | ------------------------ |
| `entity`      | Things the business keeps track of                   | `concepts`               |
| `role`        | Who does what                                        | `actors`                 |
| `process`     | How things happen, with `steps`                      | `journeys`, `workflows`  |
| `surface`     | Where people interact with the system                | `interaction-surfaces`   |
| `participant` | Organizations and systems around it                  | `ecosystem`              |
| `policy`      | Rules someone sets                                   | `governance`             |
| `scenario`    | Cases that test the model                            | `validation`, `evidence` |
| `decision`    | What was decided or is still open                    | `adr`                    |
| `term`        | Words that need a definition but aren't in the model | `glossary`               |

Any other `kind:` creates a new kind with its own section, for example `kind: regulation`.

## Files and folders

- The first folder that isn't named after a kind becomes the domain: `billing/invoice.yml` is in Billing.
- One definition per file for entities. Group small things in one file:

```yaml
# glossary.yml: a map of name to definition
terms:
  No-show: A customer who doesn't arrive and didn't cancel.
```

```yaml
# people/roles.yml: a list, with the kind taken from the file name
- name: Receptionist
  definition: Manages the calendar.
  responsibleFor: [Booking]
```

```yaml
# domains.yml: adds definitions to domains
domains:
  Billing: What is owed and what has been paid.
```

```yaml
# relationships.yml
relationships:
  - { name: requestedThrough, from: Booking, to: Booking site }
  # No from or to: defines the verb wherever it is used
  - { name: madeBy, definition: The person accountable for turning up. }
```

YAML that doesn't look like a definition is skipped, and `check` lists it. If a file of yours is in that list, add a `definition` or a `kind`.

## Configuration

`ontox.config.yml` is optional. Leave out `sidebar` and sections follow from the content. Once it is there, it is the full list, and `check` warns about kinds it doesn't show.

```yaml
title: Bookings
description: How a small clinic takes appointments.
theme: { accent: "#0e7c66" } # six-digit hex only
kinds:
  regulation: { label: Regulation, plural: Regulations, icon: shield, hue: 262 }
sidebar:
  - overview # also: explorer, map, relationships, glossary
  - section: Business
    items:
      - { kind: entity, label: Data model, view: table, groupBy: status }
      - { label: Sensitive data, filter: { sensitive: true }, icon: lock }
      - { page: guide/intro.md, label: Read me first }
```

- `view`: `list`, `table`, `cards`, `diagram` or `steps`
- `filter`: matches any field, for example `{ status: draft }` or `{ domain: billing }`
- `icon`: activity, alert, archive, bell, book, box, briefcase, building, calendar, cart, check, clock, cloud, code, compass, credit-card, database, eye, file, flag, flask, folder, globe, heart, home, key, layers, link, lock, mail, map, message, monitor, network, package, phone, pin, puzzle, route, scale, server, settings, shield, signpost, star, tag, truck, user, users, wallet, wrench, zap
- In Markdown pages, `[text](Booking)` links to a definition

## Modelling well

- Use the words the business uses. Put the other words under `aliases`.
- Name entities in the singular. Write relations as verbs, so that "Booking reserves Service" reads as a sentence.
- Make something an entity when people need to tell two of them apart. Otherwise it is an attribute.
- Don't invent facts. When the source material doesn't say, write it under `questions` and use `status: draft`.
- Mark personal data with `sensitive: true`.
- **Never put secrets or real personal data in the YAML, comments included.** `ontox build` puts the source text in the public site.
- Quote values that contain `: ` or ` #`, or that start with `*`, `&`, `[`, `{`, `@` or `%`.
