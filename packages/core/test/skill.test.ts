import { expect, test } from "bun:test";
import path from "node:path";
import { BUILTIN_PAGES, compile, ICONS, VIEWS } from "../src/index.ts";
import { BUILTIN_KINDS } from "../src/kinds.ts";

const skill = await Bun.file(
	path.resolve(import.meta.dir, "../../../skills/ontox/SKILL.md"),
).text();

/** YAML blocks, by the file name in their first comment where there is one. */
const blocks = [...skill.matchAll(/```yaml\n(.*?)```/gs)].map(
	([, text = ""], i) => [
		text.match(/^# ([\w/.-]+\.yml)/)?.[1] ?? `block-${i}.yml`,
		text,
	],
);

test("agents are taught a format that compiles", () => {
	const config = blocks.find(([, text]) => text?.startsWith("title:"))?.[1];
	const files = Object.fromEntries(
		blocks.filter(([, text]) => text !== config),
	);
	const o = compile({
		...files,
		"ontox.config.yml": config ?? "",
		"guide/intro.md": "# Hi",
		// What the snippets refer to.
		"rest.yml":
			"entities: { Service: x, Customer: x, Reservation: x }\nsurfaces: { Booking site: x }",
	});
	expect(blocks.length).toBeGreaterThan(4);
	expect(o.skipped).toEqual([]);
	// The short sidebar in the snippet leaves some kinds out on purpose.
	expect(o.diagnostics.filter((d) => d.code !== "not-in-sidebar")).toEqual([]);
});

test("agents are told about every kind, page, view and icon", () => {
	for (const { id } of BUILTIN_KINDS) expect(skill).toContain(`\`${id}\``);
	for (const name of [...BUILTIN_PAGES, ...VIEWS, ...ICONS])
		expect(skill).toContain(name);
});
