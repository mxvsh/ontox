import { CONFIG_FILES, type Report, readConfig } from "./config.ts";
import { KindRegistry } from "./kinds.ts";
import { KNOWN_KEYS, parseFile, type RawDefinition } from "./parse.ts";
import { Resolver } from "./resolve.ts";
import { buildSidebar } from "./sidebar.ts";
import {
	closest,
	humanize,
	isRecord,
	slug,
	titleize,
	toList,
	toText,
	toTextList,
} from "./text.ts";
import type {
	Attribute,
	Diagnostic,
	Domain,
	Edge,
	Ontology,
	OntologyNode,
	SourceFiles,
	SourceRef,
	Step,
	VersionInfo,
} from "./types.ts";

export interface CompileOptions {
	/** Used when the config has no title. */
	title?: string;
	version?: VersionInfo;
	versions?: VersionInfo[];
}

interface Draft {
	raw: RawDefinition;
	node: OntologyNode;
}

const RELATION_KEYS = new Set([
	"type",
	"to",
	"definition",
	"description",
	"cardinality",
	"owner",
	"rules",
	"examples",
]);

/** Turns source files into an ontology. Pure, so the site can run it on drafts. */
export function compile(
	files: SourceFiles,
	options: CompileOptions = {},
): Ontology {
	const diagnostics: Diagnostic[] = [];
	const report: Report = (severity, code, message, file, line) => {
		diagnostics.push({ severity, code, message, file, ...(line && { line }) });
	};
	const kinds = new KindRegistry();
	const config = readConfig(files, kinds, report);

	const used = new Set<string>();
	const skipped: string[] = [];
	const drafts: Draft[] = [];
	const relationships: RawDefinition[] = [];
	const domains = new Map<string, Domain>();

	const useDomain = (name: string) => {
		const id = slug(name);
		if (!domains.has(id)) domains.set(id, { id, name: titleize(name) });
		return id;
	};

	for (const file of Object.keys(files).sort()) {
		if (!/\.ya?ml$/i.test(file) || CONFIG_FILES.includes(file)) continue;
		const place = readPlace(file, kinds);
		const parsed = parseFile(
			file,
			files[file] ?? "",
			kinds,
			place.kind !== undefined,
		);
		diagnostics.push(...parsed.diagnostics);
		if (parsed.definitions.length > 0 || parsed.diagnostics.length > 0)
			used.add(file);
		else skipped.push(file);

		for (const raw of parsed.definitions) {
			const kind = readKind(raw, place.kind, kinds);
			if (kind === "relationship") {
				relationships.push(raw);
				continue;
			}
			const name = toText(raw.value.name) ?? titleize(place.stem);
			if (kind === "domain") {
				const id = slug(toText(raw.value.id) ?? name);
				domains.set(id, { id, name, definition: definitionOf(raw.value) });
				continue;
			}
			kinds.declare(kind);
			const domain = toText(raw.value.domain) ?? place.domain;
			drafts.push({
				raw,
				node: toNode(raw, kind, name, domain && useDomain(domain)),
			});
		}
	}

	// Ids first, so that everything after can refer to them.
	const byId = new Map<string, OntologyNode>();
	for (const { node } of drafts) {
		const existing = byId.get(node.id);
		if (existing) {
			report(
				"error",
				"duplicate-name",
				`"${node.name}" is already defined in ${existing.source.file}:${existing.source.line}`,
				node.source.file,
				node.source.line,
			);
			let n = 2;
			while (byId.has(`${node.id}-${n}`)) n++;
			node.id = `${node.id}-${n}`;
		}
		byId.set(node.id, node);
	}
	const nodes = drafts.map((d) => d.node);
	const resolver = new Resolver(nodes);
	const names = nodes.map((n) => n.name);

	/** Resolves a reference that must exist, and reports it when it doesn't. */
	const mustResolve = (
		reference: string,
		subject: string,
		source: SourceRef,
		line = source.line,
	): OntologyNode | undefined => {
		const matches = resolver.matches(reference);
		const [match] = matches;
		if (!match) {
			const suggestion = closest(reference, names);
			report(
				"error",
				"broken-reference",
				`${subject} points to "${reference}", which isn't defined${suggestion ? `. Did you mean "${suggestion}"?` : ""}`,
				source.file,
				line,
			);
		} else if (
			matches.length > 1 &&
			matches.filter((m) => m.kind === "entity").length !== 1
		) {
			report(
				"warning",
				"ambiguous-reference",
				`${subject} points to "${reference}", which could be ${matches.map((m) => m.id).join(" or ")}. Using ${match.id}`,
				source.file,
				line,
			);
		}
		return match;
	};

	const edges = new Map<string, Edge>();
	const addEdge = (edge: Omit<Edge, "id" | "label">) => {
		const id = `${edge.from}~${slug(edge.type)}~${edge.to}`;
		const existing = edges.get(id);
		if (existing) {
			// A field may repeat what a relation already says. Two relations may not.
			if (edge.origin === "relation" && existing.origin === "relation")
				report(
					"warning",
					"duplicate-relation",
					`"${humanize(edge.type)}" to this target is declared twice`,
					edge.source.file,
					edge.source.line,
				);
			return;
		}
		edges.set(id, { id, label: humanize(edge.type), ...edge });
	};

	for (const { raw, node } of drafts) {
		for (const reference of toTextList(raw.value.extends)) {
			const target = mustResolve(
				reference,
				`"extends"`,
				node.source,
				raw.keyLines.extends,
			);
			if (!target) continue;
			node.extends.push(target.id);
			addEdge({
				...emptyEdge(node.source),
				type: "extends",
				from: node.id,
				to: target.id,
				origin: "extends",
			});
		}
		for (const relation of readRelations(raw)) {
			if (!relation.type || relation.targets.length === 0) {
				report(
					"error",
					"invalid-relation",
					"a relation needs a verb and a target, for example `reserves: Service`",
					relation.source.file,
					relation.source.line,
				);
				continue;
			}
			for (const reference of relation.targets) {
				const target = mustResolve(
					reference,
					`"${relation.type}"`,
					relation.source,
				);
				if (target)
					addEdge({
						...relation.details,
						source: relation.source,
						type: relation.type,
						from: node.id,
						to: target.id,
						origin: "relation",
					});
			}
		}
	}

	// Standalone relationships: a full edge, or a definition for a verb.
	const verbs = new Map<string, RawDefinition>();
	for (const raw of relationships) {
		const type = toText(raw.value.name) ?? toText(raw.value.type);
		const from = toTextList(raw.value.from);
		const to = toTextList(raw.value.to);
		if (!type) {
			report(
				"error",
				"invalid-relation",
				"a relationship needs a name",
				raw.source.file,
				raw.source.line,
			);
			continue;
		}
		if (from.length === 0 && to.length === 0) {
			verbs.set(slug(type), raw);
			continue;
		}
		for (const [end, list] of Object.entries({ from, to })) {
			if (list.length === 0)
				report(
					"error",
					"invalid-relation",
					`relationship "${type}" has no "${end}"`,
					raw.source.file,
					raw.source.line,
				);
		}
		for (const fromRef of from) {
			const source = mustResolve(
				fromRef,
				`"from"`,
				raw.source,
				raw.keyLines.from,
			);
			for (const toRef of to) {
				const target = mustResolve(toRef, `"to"`, raw.source, raw.keyLines.to);
				if (source && target)
					addEdge({
						...edgeDetails(raw.value, new Set(["name", "kind", "from", "id"])),
						source: raw.source,
						type,
						from: source.id,
						to: target.id,
						origin: "relation",
					});
			}
		}
	}

	for (const { raw, node } of drafts)
		linkFields(raw, node, resolver, addEdge, report);

	for (const edge of edges.values()) {
		const verb = verbs.get(slug(edge.type));
		if (!verb) continue;
		const shared = edgeDetails(verb.value, new Set(["name", "kind", "id"]));
		edge.definition ??= shared.definition;
		edge.cardinality ??= shared.cardinality;
		edge.owner ??= shared.owner;
		if (edge.rules.length === 0) edge.rules = shared.rules;
		if (edge.examples.length === 0) edge.examples = shared.examples;
		edge.fields = { ...shared.fields, ...edge.fields };
	}

	for (const node of nodes) {
		if (!node.definition)
			report(
				"warning",
				"missing-definition",
				`"${node.name}" has no definition`,
				node.source.file,
				node.source.line,
			);
	}
	breakCycles(nodes, byId, edges, report);

	const edgeList = [...edges.values()];
	const sidebar = buildSidebar({
		nodes,
		edges: edgeList,
		kinds,
		files,
		config,
		report,
	});
	for (const file of [config.file, ...sidebar.pages])
		if (file in files) used.add(file);

	return {
		schema: 1,
		title: config.title ?? options.title ?? "Ontology",
		description: config.description,
		accent: config.accent,
		version: options.version,
		versions: options.versions ?? [],
		kinds: kinds.sorted(),
		domains: [...domains.values()]
			.filter((d) => d.definition || nodes.some((n) => n.domain === d.id))
			.sort((a, b) => a.name.localeCompare(b.name)),
		nodes,
		edges: edgeList,
		sidebar: sidebar.groups,
		diagnostics: diagnostics.sort(
			(a, b) =>
				Number(a.severity === "warning") - Number(b.severity === "warning") ||
				a.file.localeCompare(b.file) ||
				(a.line ?? 0) - (b.line ?? 0),
		),
		skipped,
		sources: Object.fromEntries(
			[...used].sort().map((file) => [file, files[file] ?? ""]),
		),
	};
}

/** What a file's location says about its contents. */
function readPlace(file: string, kinds: KindRegistry) {
	const segments = file.split("/");
	const stem = (segments.pop() ?? file).replace(/\.ya?ml$/i, "");
	const folderKinds = segments.map((s) => kinds.fromName(s));
	const domain = segments.find((_, i) => !folderKinds[i]);
	const nearest = folderKinds.findLast((k) => k && k !== "domain");
	// `people/roles.yml` holds roles, but `scheduling/process.yml` may be anything.
	const stemKind = kinds.fromName(stem);
	const plural = stemKind && slug(stem) !== stemKind ? stemKind : undefined;
	return { stem, domain, kind: nearest ?? plural };
}

function readKind(
	raw: RawDefinition,
	placeKind: string | undefined,
	kinds: KindRegistry,
): string {
	const { value } = raw;
	const written = toText(value.kind);
	if (written) return kinds.resolve(written);
	if (raw.kindHint) return raw.kindHint;
	if (placeKind) return placeKind;
	if ("steps" in value) return "process";
	if ("from" in value && "to" in value) return "relationship";
	return "entity";
}

const definitionOf = (value: Record<string, unknown>) =>
	toText(value.definition) ?? toText(value.description);

function toNode(
	raw: RawDefinition,
	kind: string,
	name: string,
	domain: string | undefined,
): OntologyNode {
	const { value } = raw;
	const fields = omit(value, KNOWN_KEYS);
	if (value.definition !== undefined && value.description !== undefined)
		fields.description = value.description;
	return {
		id: `${kind}/${slug(toText(value.id) ?? name) || "unnamed"}`,
		kind,
		name,
		definition: definitionOf(value),
		status: toText(value.status),
		domain: domain || undefined,
		aliases: toTextList(value.aliases),
		tags: toTextList(value.tags),
		extends: [],
		attributes: readAttributes(value.attributes),
		steps: readSteps(value.steps),
		rules: toTextList(value.rules),
		questions: toTextList(value.questions),
		examples: toList(value.examples),
		fields,
		source: raw.source,
	};
}

/** `startsAt: datetime`, `startsAt: { type: datetime }` or a list with names. */
function readAttributes(value: unknown): Attribute[] {
	const entries: [string | undefined, unknown][] = Array.isArray(value)
		? value.map((item) =>
				isRecord(item) ? [toText(item.name), item] : [toText(item), {}],
			)
		: isRecord(value)
			? Object.entries(value)
			: [];
	return entries.flatMap(([name, detail]) => {
		if (!name) return [];
		const options = isRecord(detail) ? detail : { type: detail };
		return [
			{
				name,
				type: toText(options.type),
				required: options.required === true,
				sensitive: options.sensitive === true,
				notes:
					toText(options.notes) ??
					toText(options.definition) ??
					toText(options.description),
				extra: omit(
					options,
					new Set([
						"name",
						"type",
						"required",
						"sensitive",
						"notes",
						"definition",
						"description",
					]),
				),
			},
		];
	});
}

function readSteps(value: unknown): Step[] {
	return toList(value).flatMap((item) => {
		if (!isRecord(item)) {
			const name = toText(item);
			return name ? [{ name, fields: {} }] : [];
		}
		const name = toText(item.name) ?? toText(item.step);
		if (!name) return [];
		return [
			{
				name,
				description: definitionOf(item),
				fields: omit(
					item,
					new Set(["name", "step", "definition", "description"]),
				),
			},
		];
	});
}

type EdgeDetails = Pick<
	Edge,
	"definition" | "cardinality" | "owner" | "rules" | "examples" | "fields"
>;

function edgeDetails(
	value: Record<string, unknown>,
	ignore: Set<string> = new Set(),
): EdgeDetails {
	return {
		definition: definitionOf(value),
		cardinality: toText(value.cardinality),
		owner: toText(value.owner),
		rules: toTextList(value.rules),
		examples: toList(value.examples),
		fields: omit(value, RELATION_KEYS.union(ignore)),
	};
}

const emptyEdge = (source: SourceRef) => ({ ...edgeDetails({}), source });

interface RawRelation {
	type?: string;
	targets: string[];
	details: EdgeDetails;
	source: SourceRef;
}

/** `- reserves: Service`, `- { type: reserves, to: Service }` or `reserves: Service`. */
function readRelations(raw: RawDefinition): RawRelation[] {
	const { relations } = raw.value;
	const sourceAt = (i: number) => raw.relationSources[i] ?? raw.source;
	if (isRecord(relations)) {
		return Object.entries(relations).map(([type, value], i) => {
			const options = isRecord(value) ? value : { to: value };
			return {
				type,
				targets: toTextList(options.to),
				details: edgeDetails(options),
				source: sourceAt(i),
			};
		});
	}
	return toList(relations).map((item, i) => {
		const source = sourceAt(i);
		if (!isRecord(item))
			return { targets: [], details: edgeDetails({}), source };
		if ("to" in item)
			return {
				type: toText(item.type),
				targets: toTextList(item.to),
				details: edgeDetails(item),
				source,
			};
		const verb = Object.keys(item).find((key) => !RELATION_KEYS.has(key));
		return {
			type: verb,
			targets: verb ? toTextList(item[verb]) : [],
			details: edgeDetails(item, new Set(verb ? [verb] : [])),
			source,
		};
	});
}

/**
 * Links custom fields and steps that name other definitions. A field may be plain
 * text, so a miss is only reported when its neighbours in the same list resolved.
 */
function linkFields(
	raw: RawDefinition,
	node: OntologyNode,
	resolver: Resolver,
	addEdge: (edge: Omit<Edge, "id" | "label">) => void,
	report: Report,
) {
	const link = (type: string, value: unknown, line?: number) => {
		const references = toList(value).filter((v) => typeof v === "string");
		const found = references.map((r) => resolver.find(r));
		if (!found.some(Boolean)) return;
		for (const [i, target] of found.entries()) {
			if (!target)
				report(
					"warning",
					"broken-reference",
					`"${type}" lists "${references[i]}", which isn't defined`,
					node.source.file,
					line ?? node.source.line,
				);
			else if (target !== node)
				addEdge({
					...emptyEdge(node.source),
					type,
					from: node.id,
					to: target.id,
					origin: "field",
				});
		}
	};
	for (const [key, value] of Object.entries(node.fields))
		link(key, value, raw.keyLines[key]);
	for (const step of node.steps)
		for (const [key, value] of Object.entries(step.fields))
			link(key, value, raw.keyLines.steps);
}

/** Inheritance must be a tree, or walking it would never end. */
function breakCycles(
	nodes: OntologyNode[],
	byId: Map<string, OntologyNode>,
	edges: Map<string, Edge>,
	report: Report,
) {
	const done = new Set<OntologyNode>();
	const visit = (node: OntologyNode, path: OntologyNode[]) => {
		if (done.has(node)) return;
		for (const parentId of [...node.extends]) {
			const parent = byId.get(parentId);
			if (!parent) continue;
			const start = [...path, node].indexOf(parent);
			if (start === -1) {
				visit(parent, [...path, node]);
				continue;
			}
			const loop = [...path, node].slice(start).map((n) => n.name);
			report(
				"error",
				"inheritance-cycle",
				`"extends" goes in a circle: ${[...loop, parent.name].join(" → ")}`,
				node.source.file,
				node.source.line,
			);
			node.extends = node.extends.filter((id) => id !== parentId);
			edges.delete(`${node.id}~extends~${parentId}`);
		}
		done.add(node);
	};
	for (const node of nodes) visit(node, []);
}

function omit(value: Record<string, unknown>, keys: Set<string>) {
	return Object.fromEntries(
		Object.entries(value).filter(([key]) => !keys.has(key)),
	);
}
