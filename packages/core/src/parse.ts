import {
	type Document,
	isMap,
	isScalar,
	isSeq,
	LineCounter,
	type Node,
	type Pair,
	parseAllDocuments,
	type YAMLMap,
} from "yaml";
import type { KindRegistry } from "./kinds.ts";
import { isRecord, toText } from "./text.ts";
import type { Diagnostic, SourceRef } from "./types.ts";

/** One definition as written, before it has a meaning. */
export interface RawDefinition {
	value: Record<string, unknown>;
	/** Set when the definition sits under a key such as `roles:`. */
	kindHint?: string;
	source: SourceRef;
	/** Line of each top-level key, for precise messages. */
	keyLines: Record<string, number>;
	/** Source of each entry under `relations:`, in order. */
	relationSources: SourceRef[];
}

export interface ParsedFile {
	definitions: RawDefinition[];
	diagnostics: Diagnostic[];
}

/** Keys that only an ontology definition would have. */
const STRONG_KEYS = ["kind", "definition", "attributes", "relations", "steps"];

/** Keys with a meaning of their own; everything else ends up in `fields`. */
export const KNOWN_KEYS = new Set([
	...STRONG_KEYS,
	"id",
	"name",
	"description",
	"status",
	"domain",
	"aliases",
	"tags",
	"extends",
	"rules",
	"questions",
	"examples",
]);

export function parseFile(
	file: string,
	text: string,
	kinds: KindRegistry,
	/** True when the folder already says what the file holds. */
	trusted: boolean,
): ParsedFile {
	const lines = new LineCounter();
	const definitions: RawDefinition[] = [];
	const diagnostics: Diagnostic[] = [];
	const documents = [
		...parseAllDocuments(text, { lineCounter: lines, merge: true }),
	];
	const lastLine = text.trimEnd().split("\n").length;

	const lineAt = (offset: number) => lines.linePos(offset).line;
	const locate = (start: Node, end: Node = start): SourceRef => {
		const from = start.range?.[0] ?? 0;
		const to = end.range?.[1] ?? from;
		return {
			file,
			line: lineAt(from),
			endLine: lineAt(Math.max(from, to - 1)),
		};
	};
	const locatePair = (pair: Pair): SourceRef => {
		const key = pair.key as Node;
		return locate(key, (pair.value as Node | null) ?? key);
	};

	const add = (
		map: YAMLMap,
		doc: Document,
		source: SourceRef,
		extra: { kindHint?: string; defaults?: Record<string, unknown> } = {},
	) => {
		const value = map.toJS(doc) as Record<string, unknown>;
		const keyLines: Record<string, number> = {};
		let relationSources: SourceRef[] = [];
		for (const pair of map.items) {
			const key = keyOf(pair);
			if (!key) continue;
			keyLines[key] = locatePair(pair).line;
			if (key !== "relations") continue;
			if (isSeq(pair.value))
				relationSources = pair.value.items.map((i) => locate(i as Node));
			else if (isMap(pair.value))
				relationSources = pair.value.items.map(locatePair);
		}
		definitions.push({
			value: { ...extra.defaults, ...value },
			kindHint: extra.kindHint,
			source,
			keyLines,
			relationSources,
		});
	};

	/** `roles:` holding a list, or a map of name → definition. */
	const addCollection = (
		pair: Pair,
		doc: Document,
		kindHint: string,
		defaults: Record<string, unknown>,
	) => {
		if (isSeq(pair.value)) {
			for (const item of pair.value.items) {
				if (isMap(item)) add(item, doc, locate(item), { kindHint, defaults });
				else if (isScalar(item))
					addPlain(
						toText(item.value),
						undefined,
						locate(item),
						kindHint,
						defaults,
					);
			}
		} else if (isMap(pair.value)) {
			for (const entry of pair.value.items) {
				const name = keyOf(entry);
				if (isMap(entry.value))
					add(entry.value, doc, locatePair(entry), {
						kindHint,
						defaults: { ...defaults, name },
					});
				else {
					const text = isScalar(entry.value)
						? toText(entry.value.value)
						: undefined;
					addPlain(name, text, locatePair(entry), kindHint, defaults);
				}
			}
		}
	};

	const addPlain = (
		name: string | undefined,
		definition: string | undefined,
		source: SourceRef,
		kindHint: string,
		defaults: Record<string, unknown>,
	) => {
		if (!name) return;
		definitions.push({
			value: { ...defaults, name, ...(definition && { definition }) },
			kindHint,
			source,
			keyLines: {},
			relationSources: [],
		});
	};

	for (const doc of documents) {
		if (doc.errors.length > 0) {
			for (const error of doc.errors) {
				diagnostics.push({
					severity: "error",
					code: "invalid-yaml",
					message:
						error.message.split("\n")[0]?.replace(/ at line.*$/, "") ?? "",
					file,
					line: error.linePos?.[0].line,
				});
			}
			continue;
		}
		const root = doc.contents;
		try {
			if (isSeq(root)) {
				for (const item of root.items) {
					if (isMap(item) && (trusted || isDefinition(item.toJS(doc))))
						add(item, doc, locate(item));
				}
			} else if (isMap(root)) {
				const value = root.toJS(doc) as Record<string, unknown>;
				const single = ["name", ...STRONG_KEYS].some((key) => key in value);
				const collections = single ? [] : collectionsIn(root, kinds);
				if (collections.length > 0) {
					const defaults =
						isRecord(value) && toText(value.domain)
							? { domain: value.domain }
							: {};
					for (const [pair, hint] of collections)
						addCollection(pair, doc, hint, defaults);
				} else if (trusted || isDefinition(value)) {
					// A file with one definition keeps its comments in the source view.
					const whole = documents.length === 1;
					add(
						root,
						doc,
						whole ? { file, line: 1, endLine: lastLine } : locate(root),
					);
				}
			}
		} catch (error) {
			diagnostics.push({
				severity: "error",
				code: "invalid-yaml",
				message: error instanceof Error ? error.message : String(error),
				file,
			});
		}
	}

	return { definitions, diagnostics };
}

function keyOf(pair: Pair): string | undefined {
	return isScalar(pair.key) ? toText(pair.key.value) : undefined;
}

function collectionsIn(map: YAMLMap, kinds: KindRegistry): [Pair, string][] {
	return map.items.flatMap((pair): [Pair, string][] => {
		const key = keyOf(pair);
		// `relations:` and `domain:` are fields of a single definition, not collections.
		if (!key || KNOWN_KEYS.has(key)) return [];
		const kind = kinds.fromName(key);
		return kind && (isSeq(pair.value) || isMap(pair.value))
			? [[pair, kind]]
			: [];
	});
}

/** Keeps unrelated YAML, such as a docker-compose file, out of the ontology. */
function isDefinition(value: unknown): boolean {
	if (!isRecord(value)) return false;
	if (STRONG_KEYS.some((key) => key in value)) return true;
	return "name" in value && Object.keys(value).every((k) => KNOWN_KEYS.has(k));
}
