import { describe, expect, test } from "bun:test";
import {
	compile,
	diffLines,
	diffOntologies,
	findPath,
	Graph,
	humanize,
	matchesFilter,
	type Ontology,
	search,
} from "../src/index.ts";

const codes = (o: Ontology) => o.diagnostics.map((d) => d.code);
const labels = (o: Ontology) =>
	o.sidebar.map((g) => [g.label, g.items.map((s) => s.label)] as const);

describe("organizing", () => {
	test("infers kind from key, folder, file name and shape", () => {
		const { nodes } = compile({
			"a.yml": "kind: regulation\nname: GDPR\ndefinition: x",
			"policies/b.yml": "name: B\nanything: goes",
			"people/roles.yml": "- name: Clerk",
			"c.yml": "name: C\nsteps: [one, two]",
			"d.yml": "name: D\ndefinition: x",
			"terms.yml": "terms:\n  No-show: Did not arrive.",
		});
		expect(nodes.map((n) => n.id).sort()).toEqual([
			"entity/d",
			"policy/b",
			"process/c",
			"regulation/gdpr",
			"role/clerk",
			"term/no-show",
		]);
	});

	test("takes the domain from the field, then the first unfamiliar folder", () => {
		const { nodes, domains } = compile({
			"billing/entities/invoice.yml": "name: Invoice\ndefinition: x",
			"billing/other.yml": "name: Other\ndomain: People\ndefinition: x",
			"entities/root.yml": "name: Root\ndefinition: x",
		});
		expect(Object.fromEntries(nodes.map((n) => [n.name, n.domain]))).toEqual({
			Invoice: "billing",
			Other: "people",
			Root: undefined,
		});
		expect(domains.map((d) => d.name)).toEqual(["Billing", "People"]);
	});

	test("leaves unrelated YAML out, including its text", () => {
		const o = compile({
			"docker-compose.yml":
				"name: app\nservices:\n  db:\n    password: hunter2",
			"booking.yml": "name: Booking\ndefinition: x",
		});
		expect(o.nodes).toHaveLength(1);
		expect(o.skipped).toEqual(["docker-compose.yml"]);
		expect(JSON.stringify(o)).not.toContain("hunter2");
	});

	test("names a definition after its file when it has no name", () => {
		const { nodes } = compile({ "staff-member.yml": "definition: x" });
		expect(nodes[0]?.name).toBe("Staff member");
	});
});

describe("relations", () => {
	const o = compile({
		"booking.yml": `name: Booking
definition: x
aliases: [Appointment]
relations:
  - reserves: Service
    cardinality: many-to-one
  - { type: madeBy, to: [customer] }`,
		"service.yml": "name: Service\ndefinition: x",
		"customer.yml": "name: Customer\ndefinition: x",
		"invoice.yml":
			"name: Invoice\ndefinition: x\nrelations: { bills: appointment }",
		"gdpr.yml":
			"kind: regulation\nname: GDPR\ndefinition: x\nappliesTo: [Customer]\nnote: plain text",
		"verbs.yml":
			"relationships:\n  - name: made by\n    definition: Who asked.",
	});

	test("reads every form and links custom fields", () => {
		expect(o.diagnostics).toEqual([]);
		expect(o.edges.map((e) => `${e.from} ${e.label} ${e.to}`)).toEqual([
			"entity/booking reserves entity/service",
			"entity/booking made by entity/customer",
			"entity/invoice bills entity/booking",
			"regulation/gdpr applies to entity/customer",
		]);
	});

	test("points at the relation's own lines", () => {
		expect(o.edges[0]?.source).toEqual({
			file: "booking.yml",
			line: 5,
			endLine: 6,
		});
	});

	test("shares a verb's definition", () => {
		expect(o.edges[1]?.definition).toBe("Who asked.");
	});

	test("finds the shortest path in either direction", () => {
		expect(
			findPath(o.edges, "entity/service", "entity/invoice")?.nodes,
		).toEqual(["entity/service", "entity/booking", "entity/invoice"]);
		expect(findPath([], "a", "b")).toBeUndefined();
	});
});

describe("inheritance", () => {
	test("collects attributes and relations from supertypes", () => {
		const graph = new Graph(
			compile({
				"person.yml":
					"name: Person\ndefinition: x\nattributes: { email: string, name: string }\nrelations: { livesAt: Address }",
				"address.yml": "name: Address\ndefinition: x",
				"customer.yml":
					"name: Customer\ndefinition: x\nextends: Person\nattributes: { name: text }",
			}),
		);
		expect(
			graph.inheritedAttributes("entity/customer").map((a) => a.item.name),
		).toEqual(["email"]);
		expect(
			graph.inheritedRelations("entity/customer").map((r) => r.item.to),
		).toEqual(["entity/address"]);
		expect(graph.subtypes("entity/person").map((n) => n.name)).toEqual([
			"Customer",
		]);
	});

	test("reports and breaks a cycle", () => {
		const o = compile({
			"a.yml": "name: A\ndefinition: x\nextends: B",
			"b.yml": "name: B\ndefinition: x\nextends: A",
		});
		expect(codes(o)).toEqual(["inheritance-cycle"]);
		expect(o.nodes.flatMap((n) => n.extends)).toHaveLength(1);
		expect(o.edges).toHaveLength(1);
	});
});

describe("checking", () => {
	test("reports broken references with a line and a suggestion", () => {
		const o = compile({
			"a.yml": "name: Invoice\ndefinition: x\nrelations:\n  - bills: Bokking",
			"b.yml": "name: Booking\ndefinition: x",
		});
		expect(o.diagnostics).toEqual([
			{
				severity: "error",
				code: "broken-reference",
				message: `"bills" points to "Bokking", which isn't defined. Did you mean "Booking"?`,
				file: "a.yml",
				line: 4,
			},
		]);
	});

	test("reports duplicates, missing definitions and invalid YAML", () => {
		const o = compile({
			"a.yml": "name: A\ndefinition: x",
			"b.yml": "name: A\nkind: entity",
			"c.yml": "name: [oops",
		});
		expect(codes(o).sort()).toEqual([
			"duplicate-name",
			"invalid-yaml",
			"missing-definition",
		]);
		expect(o.nodes.map((n) => n.id)).toEqual(["entity/a", "entity/a-2"]);
	});

	test("survives values of the wrong type", () => {
		const o = compile({
			"a.yml":
				"name: 12\ndefinition: [1]\nattributes: 5\nrelations: text\nsteps: { a: 1 }\nrules: { a: b }\naliases: 3",
			"b.yml": "",
			"c.yml": "just text",
			"d.yml": "- 1\n- null",
		});
		expect(o.nodes.map((n) => n.name)).toEqual(["12"]);
	});
});

describe("sidebar", () => {
	const files = {
		"a.yml": "name: A\ndefinition: x",
		"b.yml": "kind: regulation\nname: B\ndefinition: x",
	};

	test("follows from the content when there is no config", () => {
		expect(labels(compile(files))).toEqual([
			[undefined, ["Overview", "Architecture Explorer", "Map"]],
			["Model", ["Domain Ontologies"]],
			["Reference", ["Regulations", "Glossary"]],
		]);
	});

	test("follows the config, and reports what it leaves out", () => {
		const o = compile({
			...files,
			"intro.md": "# Hi",
			"secret.md": "not linked",
			"ontox.config.yml": `
sidebar:
  - overview
  - section: Things
    items:
      - { kind: entity, label: Data model, view: table, groupBy: status }
      - { page: intro.md, label: Start here }
      - glosary`,
		});
		expect(labels(o)).toEqual([
			[undefined, ["Overview"]],
			["Things", ["Data model", "Start here"]],
		]);
		expect(o.diagnostics.map((d) => d.message)).toEqual([
			`sidebar: nothing is called "glosary", did you mean "glossary"?`,
			"Regulations exist but no sidebar item shows them",
		]);
		expect(Object.keys(o.sources)).not.toContain("secret.md");
	});

	test("a kind declared in the config is recognized as a folder", () => {
		const o = compile({
			"ontox.config.yml": "kinds:\n  regulation: { icon: shield }",
			"regulations/gdpr.yml": "name: GDPR\ndefinition: x",
		});
		expect(o.nodes[0]?.id).toBe("regulation/gdpr");
		expect(o.kinds.regulation?.icon).toBe("shield");
	});

	test("rejects an accent that isn't a colour", () => {
		const o = compile({
			"ontox.config.yml": 'theme: { accent: "red;}</style>" }',
		});
		expect(o.accent).toBeUndefined();
		expect(codes(o)).toEqual(["invalid-config"]);
	});
});

describe("using the result", () => {
	const o = compile({
		"a.yml":
			"name: Booking\ndefinition: Reserved time.\naliases: [Appointment]\nstatus: draft\nattributes: { notes: { type: text, sensitive: true } }",
		"b.yml":
			"name: Booking site\nkind: surface\ndefinition: x\nregion: [EU, US]",
	});

	test("search ranks exact names first and finds aliases", () => {
		const ids = (q: string) =>
			search(o, q).flatMap((r) => (r.type === "node" ? r.node.id : []));
		expect(ids("booking")).toEqual(["entity/booking", "surface/booking-site"]);
		expect(ids("appoint")).toEqual(["entity/booking"]);
		expect(ids("reserved time")).toEqual(["entity/booking"]);
		expect(ids("nothing like it")).toEqual([]);
	});

	test("filters match built-in, custom and computed fields", () => {
		const names = (filter: Record<string, unknown>) =>
			o.nodes.filter((n) => matchesFilter(n, filter)).map((n) => n.name);
		expect(names({ sensitive: true })).toEqual(["Booking"]);
		expect(names({ region: "eu" })).toEqual(["Booking site"]);
		expect(names({ status: ["draft", "open"] })).toEqual(["Booking"]);
	});

	test("diffs by meaning and by line", () => {
		const next = compile({
			...o.sources,
			"a.yml": "name: Booking\ndefinition: Changed.",
			"c.yml": "name: New\ndefinition: x",
		});
		expect(
			diffOntologies(o, next).nodes.map((c) => [c.type, c.node.name]),
		).toEqual([
			["changed", "Booking"],
			["added", "New"],
		]);
		const custom = compile({
			...o.sources,
			"b.yml": "name: Booking site\nkind: surface\ndefinition: x\nregion: EU",
		});
		expect(diffOntologies(o, custom).nodes[0]?.fields).toEqual(["region"]);
		expect(diffLines("a\nb\nc", "a\nx\nc").map((l) => l.type)).toEqual([
			"same",
			"removed",
			"added",
			"same",
		]);
	});

	test("reads verbs aloud", () => {
		expect(humanize("madeBy")).toBe("made by");
		expect(humanize("ownerID")).toBe("owner ID");
		expect(humanize("GDPR")).toBe("GDPR");
	});
});
