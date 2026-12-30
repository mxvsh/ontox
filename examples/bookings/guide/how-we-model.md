# How we model

This page is a plain Markdown file. Add one to the `sidebar` in `ontox.config.yml` and it shows up in the site.

## Naming

- Use the word customers use. If staff say "appointment" and customers say "booking", pick one and list the other under `aliases`.
- Name entities in the singular: **Booking**, not Bookings.
- Write relations as verbs, so that a relation reads as a sentence: _Booking reserves Service_.

## When to add an entity

Add one when people need to tell two of them apart. A price is an attribute of a service. An invoice is an entity, because someone will ask for _that_ invoice.

## Status

| Status       | Meaning                                 |
| ------------ | --------------------------------------- |
| `draft`      | Being discussed. Don't build on it yet. |
| `approved`   | Agreed by the domain owner.             |
| `deprecated` | Still in use, but going away.           |
