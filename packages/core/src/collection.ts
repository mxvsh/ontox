import { isRecord, slug, titleize, toList, toText } from "./text.ts";
import type { Ontology, OntologyNode } from "./types.ts";

/** The value of any field, built-in or custom, by the name used in YAML. */
export function fieldOf(node: OntologyNode, key: string): unknown {
	if (key === "sensitive") return node.attributes.some((a) => a.sensitive);
	if (key === "tag") return node.tags;
	if (key in node.fields) return node.fields[key];
	return (node as unknown as Record<string, unknown>)[key];
}

/** Every key must match. A list matches when it shares at least one value. */
export function matchesFilter(
	node: OntologyNode,
	filter: Record<string, unknown>,
): boolean {
	return Object.entries(filter).every(([key, wanted]) => {
		const actual = toList(fieldOf(node, key)).map(comparable);
		return toList(wanted)
			.map(comparable)
			.some((w) => actual.includes(w));
	});
}

const comparable = (value: unknown) =>
	typeof value === "string" ? slug(value) : value;

export interface NodeGroup {
	/** Undefined for nodes without a value. */
	key?: string;
	label: string;
	nodes: OntologyNode[];
}

export function groupNodes(
	ontology: Pick<Ontology, "domains" | "kinds">,
	nodes: OntologyNode[],
	groupBy: string,
): NodeGroup[] {
	const groups = new Map<string | undefined, NodeGroup>();
	for (const node of nodes) {
		const values = toList(fieldOf(node, groupBy))
			.filter((v) => !isRecord(v))
			.map(toText);
		for (const key of values.length > 0 ? values : [undefined]) {
			const group = groups.get(key);
			if (group) group.nodes.push(node);
			else
				groups.set(key, {
					key,
					label: groupLabel(ontology, groupBy, key),
					nodes: [node],
				});
		}
	}
	return [...groups.values()].sort((a, b) => {
		if (!a.key || !b.key) return Number(!a.key) - Number(!b.key);
		return a.label.localeCompare(b.label);
	});
}

function groupLabel(
	ontology: Pick<Ontology, "domains" | "kinds">,
	groupBy: string,
	key: string | undefined,
): string {
	if (!key) return `No ${titleize(groupBy).toLowerCase()}`;
	if (groupBy === "domain")
		return ontology.domains.find((d) => d.id === key)?.name ?? titleize(key);
	if (groupBy === "kind") return ontology.kinds[key]?.plural ?? titleize(key);
	return groupBy === "status" ? titleize(key) : key;
}
