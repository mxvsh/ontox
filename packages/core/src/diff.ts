import type { Edge, Ontology, OntologyNode } from "./types.ts";

export interface NodeChange {
	type: "added" | "removed" | "changed";
	node: OntologyNode;
	/** Which parts and custom fields differ, for changed nodes. */
	fields: string[];
}

export interface EdgeChange {
	type: "added" | "removed" | "changed";
	edge: Edge;
}

const NODE_PARTS = [
	"name",
	"definition",
	"status",
	"domain",
	"aliases",
	"tags",
	"extends",
	"attributes",
	"steps",
	"rules",
	"questions",
	"examples",
] as const satisfies (keyof OntologyNode)[];

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

export function diffOntologies(before: Ontology, after: Ontology) {
	const nodes: NodeChange[] = [];
	const edges: EdgeChange[] = [];

	const oldNodes = new Map(before.nodes.map((n) => [n.id, n]));
	for (const node of after.nodes) {
		const old = oldNodes.get(node.id);
		oldNodes.delete(node.id);
		if (!old) {
			nodes.push({ type: "added", node, fields: [] });
			continue;
		}
		const custom = Object.keys({ ...old.fields, ...node.fields });
		const fields = [
			...NODE_PARTS.filter((key) => !same(old[key], node[key])),
			...custom.filter((key) => !same(old.fields[key], node.fields[key])),
		];
		if (fields.length > 0) nodes.push({ type: "changed", node, fields });
	}
	for (const node of oldNodes.values())
		nodes.push({ type: "removed", node, fields: [] });

	const oldEdges = new Map(before.edges.map((e) => [e.id, e]));
	const content = ({ source: _, ...edge }: Edge) => edge;
	for (const edge of after.edges) {
		const old = oldEdges.get(edge.id);
		oldEdges.delete(edge.id);
		if (!old) edges.push({ type: "added", edge });
		else if (!same(content(old), content(edge)))
			edges.push({ type: "changed", edge });
	}
	for (const edge of oldEdges.values()) edges.push({ type: "removed", edge });

	return { nodes, edges };
}

export interface DiffLine {
	type: "same" | "added" | "removed";
	text: string;
}

/** Line diff by longest common subsequence. Fine for hand-written files. */
export function diffLines(before: string, after: string): DiffLine[] {
	const a = before.split("\n");
	const b = after.split("\n");
	const lengths = Array.from({ length: a.length + 1 }, () =>
		new Array<number>(b.length + 1).fill(0),
	);
	const at = (i: number, j: number) => lengths[i]?.[j] ?? 0;
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			(lengths[i] as number[])[j] =
				a[i] === b[j]
					? at(i + 1, j + 1) + 1
					: Math.max(at(i + 1, j), at(i, j + 1));

	const lines: DiffLine[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			lines.push({ type: "same", text: a[i] as string });
			i++;
			j++;
		} else if (i < a.length && (j >= b.length || at(i + 1, j) >= at(i, j + 1)))
			lines.push({ type: "removed", text: a[i++] as string });
		else lines.push({ type: "added", text: b[j++] as string });
	}
	return lines;
}
