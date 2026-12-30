import { Resolver } from "./resolve.ts";
import type { Attribute, Edge, Ontology, OntologyNode } from "./types.ts";

export interface Inherited<T> {
	item: T;
	from: OntologyNode;
}

export interface Path {
	nodes: string[];
	edges: string[];
}

/** Lookups over a compiled ontology. */
export class Graph extends Resolver {
	readonly #outgoing: Map<string, Edge[]>;
	readonly #incoming: Map<string, Edge[]>;
	readonly #edges: Map<string, Edge>;

	constructor(readonly ontology: Ontology) {
		super(ontology.nodes);
		this.#outgoing = Map.groupBy(ontology.edges, (e) => e.from);
		this.#incoming = Map.groupBy(ontology.edges, (e) => e.to);
		this.#edges = new Map(ontology.edges.map((e) => [e.id, e]));
	}

	edge(id: string): Edge | undefined {
		return this.#edges.get(id);
	}

	outgoing(id: string): Edge[] {
		return this.#outgoing.get(id) ?? [];
	}

	incoming(id: string): Edge[] {
		return this.#incoming.get(id) ?? [];
	}

	degree(id: string): number {
		return this.outgoing(id).length + this.incoming(id).length;
	}

	subtypes(id: string): OntologyNode[] {
		return this.incoming(id)
			.filter((e) => e.origin === "extends")
			.flatMap((e) => this.get(e.from) ?? []);
	}

	/** Supertypes, nearest first. */
	ancestors(id: string): OntologyNode[] {
		const found = new Set<OntologyNode>();
		const queue = [...(this.get(id)?.extends ?? [])];
		for (const next of queue) {
			const node = this.get(next);
			if (!node || found.has(node)) continue;
			found.add(node);
			queue.push(...node.extends);
		}
		return [...found];
	}

	/** Attributes from supertypes that the node doesn't redefine. */
	inheritedAttributes(id: string): Inherited<Attribute>[] {
		const seen = new Set(this.get(id)?.attributes.map((a) => a.name));
		return this.ancestors(id).flatMap((from) =>
			from.attributes.flatMap((item) => {
				if (seen.has(item.name)) return [];
				seen.add(item.name);
				return [{ item, from }];
			}),
		);
	}

	inheritedRelations(id: string): Inherited<Edge>[] {
		const own = new Set(this.outgoing(id).map((e) => `${e.type}~${e.to}`));
		return this.ancestors(id).flatMap((from) =>
			this.outgoing(from.id)
				.filter((e) => e.origin !== "extends" && !own.has(`${e.type}~${e.to}`))
				.map((item) => ({ item, from })),
		);
	}
}

/** The shortest connection between two nodes, following edges either way. */
export function findPath(
	edges: Edge[],
	from: string,
	to: string,
): Path | undefined {
	if (from === to) return { nodes: [from], edges: [] };
	const neighbours = new Map<string, { id: string; edge: string }[]>();
	const connect = (a: string, b: string, edge: string) => {
		const list = neighbours.get(a);
		if (list) list.push({ id: b, edge });
		else neighbours.set(a, [{ id: b, edge }]);
	};
	for (const edge of edges) {
		connect(edge.from, edge.to, edge.id);
		connect(edge.to, edge.from, edge.id);
	}
	const cameFrom = new Map<string, { id: string; edge: string } | null>([
		[from, null],
	]);
	const queue = [from];
	for (const current of queue) {
		for (const next of neighbours.get(current) ?? []) {
			if (cameFrom.has(next.id)) continue;
			cameFrom.set(next.id, { id: current, edge: next.edge });
			queue.push(next.id);
			if (next.id !== to) continue;
			const path: Path = { nodes: [to], edges: [] };
			for (let step = cameFrom.get(to); step; step = cameFrom.get(step.id)) {
				path.nodes.unshift(step.id);
				path.edges.unshift(step.edge);
			}
			return path;
		}
	}
	return undefined;
}
