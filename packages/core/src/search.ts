import type { Edge, Ontology, OntologyNode, Section } from "./types.ts";

export type SearchResult =
	| { type: "node"; node: OntologyNode; score: number; alias?: string }
	| { type: "edge"; edge: Edge; score: number }
	| { type: "section"; section: Section; score: number };

/** Ranks names above aliases, ids and definitions. Every word must match. */
export function search(
	ontology: Ontology,
	query: string,
	limit = 30,
): SearchResult[] {
	const text = query.trim().toLowerCase();
	if (!text) return [];
	const words = text.split(/\s+/);
	const results: SearchResult[] = [];
	const names = new Map(ontology.nodes.map((n) => [n.id, n.name]));

	for (const node of ontology.nodes) {
		const alias = node.aliases.find((a) => a.toLowerCase().includes(text));
		const score = Math.max(
			scoreName(node.name, text) * 10,
			alias ? scoreName(alias, text) * 8 : 0,
			node.id.includes(text) ? 4 : 0,
			containsAll(
				[node.name, node.id, node.definition, ...node.aliases, ...node.tags],
				words,
			)
				? 2
				: 0,
		);
		if (score > 0) results.push({ type: "node", node, score, alias });
	}
	for (const edge of ontology.edges) {
		if (edge.origin !== "relation") continue;
		const sentence = [names.get(edge.from), edge.label, names.get(edge.to)];
		const score = Math.max(
			scoreName(edge.label, text) * 5,
			containsAll([...sentence, edge.definition], words) ? 1 : 0,
		);
		if (score > 0) results.push({ type: "edge", edge, score });
	}
	for (const section of ontology.sidebar.flatMap((g) => g.items)) {
		const score = scoreName(section.label, text) * 9;
		if (score > 0) results.push({ type: "section", section, score });
	}
	return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

function scoreName(name: string, text: string): number {
	const value = name.toLowerCase();
	if (value === text) return 1;
	if (value.startsWith(text)) return 0.8;
	const at = value.indexOf(text);
	if (at === -1) return 0;
	return value[at - 1] === " " ? 0.7 : 0.5;
}

function containsAll(parts: (string | undefined)[], words: string[]): boolean {
	const text = parts.filter(Boolean).join(" ").toLowerCase();
	return words.every((word) => text.includes(word));
}
