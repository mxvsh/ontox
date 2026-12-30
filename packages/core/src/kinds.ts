import { pluralize, slug, titleize } from "./text.ts";
import type { KindInfo } from "./types.ts";

interface BuiltinKind extends KindInfo {
	/** Default sidebar label. */
	section: string;
	/** Folder names, file names, top-level keys and `kind:` values that mean this kind. */
	names: string[];
}

const kind = (
	id: string,
	section: string,
	icon: string,
	hue: number,
	names: string[],
	plural = pluralize(titleize(id)),
): BuiltinKind => ({
	id,
	label: titleize(id),
	plural,
	section,
	icon,
	hue,
	names,
});

export const BUILTIN_KINDS: BuiltinKind[] = [
	kind("participant", "Ecosystem", "network", 235, ["ecosystem"]),
	kind("entity", "Domain Ontologies", "box", 172, ["concept", "concepts"]),
	kind("role", "Actors & Roles", "user", 300, ["actor", "actors"]),
	kind("process", "Processes & Journeys", "route", 65, [
		"journey",
		"journeys",
		"workflow",
		"workflows",
	]),
	kind("surface", "Interaction Surfaces", "monitor", 205, [
		"interaction-surface",
		"interaction-surfaces",
	]),
	kind("policy", "Governance", "scale", 25, ["governance"]),
	kind("scenario", "Validation", "flask", 135, ["validation", "evidence"]),
	kind("decision", "Architecture Decisions", "signpost", 345, ["adr", "adrs"]),
	kind("term", "Glossary", "book", 95, ["glossary"]),
];

/** Kinds that describe the ontology itself and never become nodes. */
const META_KINDS: Record<string, string[]> = {
	relationship: ["relationship", "relationships", "relation", "relations"],
	domain: ["domain", "domains"],
};

export class KindRegistry {
	readonly info: Record<string, KindInfo> = {};
	#names = new Map<string, string>();

	constructor() {
		for (const builtin of BUILTIN_KINDS) {
			this.#alias(builtin.id, [
				builtin.id,
				slug(builtin.plural),
				...builtin.names,
			]);
		}
		for (const [id, names] of Object.entries(META_KINDS))
			this.#alias(id, names);
	}

	#alias(id: string, names: string[]) {
		for (const name of names) this.#names.set(name, id);
	}

	/** Teaches a custom kind, so that a folder with its name is recognized too. */
	declare(name: string, overrides: Partial<Omit<KindInfo, "id">> = {}): string {
		const id = this.#names.get(slug(name)) ?? slug(name);
		const base = this.info[id] ?? this.#defaults(id);
		this.info[id] = { ...base, ...overrides, id };
		if (overrides.label && !overrides.plural)
			this.info[id].plural = pluralize(overrides.label);
		this.#alias(id, [id, slug(this.info[id].plural)]);
		return id;
	}

	#defaults(id: string): KindInfo {
		const builtin = BUILTIN_KINDS.find((k) => k.id === id);
		if (builtin) {
			const { label, plural, icon, hue } = builtin;
			return { id, label, plural, icon, hue };
		}
		const label = titleize(id);
		let hash = 0;
		for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 360;
		return { id, label, plural: pluralize(label), icon: "tag", hue: hash };
	}

	/** Built-in kinds in their usual order, then custom ones by name. */
	sorted(): Record<string, KindInfo> {
		const rank = (id: string) => {
			const index = BUILTIN_KINDS.findIndex((k) => k.id === id);
			return index === -1 ? BUILTIN_KINDS.length : index;
		};
		return Object.fromEntries(
			Object.entries(this.info).sort(
				([a, x], [b, y]) => rank(a) - rank(b) || x.label.localeCompare(y.label),
			),
		);
	}

	/** The kind a folder, file or key name stands for, if any. */
	fromName(name: string): string | undefined {
		return this.#names.get(slug(name));
	}

	/** The kind written in `kind:`. Unfamiliar ones become custom kinds. */
	resolve(name: string): string {
		return this.fromName(name) ?? this.declare(name);
	}
}
