import { slug } from "./text.ts";
import type { OntologyNode } from "./types.ts";

/** Finds nodes the way people write them: by id, name or alias, in any casing. */
export class Resolver {
	#byId = new Map<string, OntologyNode>();
	#byName = new Map<string, OntologyNode[]>();

	constructor(nodes: OntologyNode[]) {
		for (const node of nodes) {
			this.#byId.set(node.id, node);
			const keys = [node.id.slice(node.kind.length + 1), node.name];
			for (const key of new Set([...keys, ...node.aliases].map(slug))) {
				const matches = this.#byName.get(key);
				if (matches) matches.push(node);
				else this.#byName.set(key, [node]);
			}
		}
	}

	get(id: string): OntologyNode | undefined {
		return this.#byId.get(id);
	}

	/** Every node a reference could mean, best match first. Entities win ties. */
	matches(reference: string): OntologyNode[] {
		const exact = this.#byId.get(reference.trim().toLowerCase());
		if (exact) return [exact];
		const found = this.#byName.get(slug(reference)) ?? [];
		return found.toSorted(
			(a, b) => Number(b.kind === "entity") - Number(a.kind === "entity"),
		);
	}

	find(reference: unknown): OntologyNode | undefined {
		return typeof reference === "string"
			? this.matches(reference)[0]
			: undefined;
	}
}
