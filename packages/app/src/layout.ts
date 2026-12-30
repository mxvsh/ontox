import type { Edge, OntologyNode } from "@ontox/core";
import type { ELK, ElkNode } from "elkjs/lib/elk-api";

export const NODE_WIDTH = 184;
const NODE_HEIGHT = 48;

/** Room each line gets where it meets the side of a box. */
const LINE_GAP = 13;

export interface Point {
	x: number;
	y: number;
}

export interface BoxPlace extends Point {
	height: number;
}

export interface Route {
	/** Consecutive points share an x or a y, so every bend is a right angle. */
	points: Point[];
	/** Centre of the label, which sits on the line. */
	label: Point;
}

export interface DiagramLayout {
	boxes: Map<string, BoxPlace>;
	routes: Map<string, Route>;
	width: number;
	height: number;
	/** How large it can be shown. Only useful to compare layouts. */
	scale: number;
}

/** Width to height of the frames diagrams are shown in, roughly. */
const FRAME = 2;

/** Trying both directions takes twice as long, which shows in large graphs. */
const TRY_BOTH_LIMIT = 120;

let engine: Promise<ELK> | undefined;

/** The engine is larger than the rest of the site, so it loads with the first diagram. */
function loadEngine(): Promise<ELK> {
	engine ??= import("elkjs/lib/elk.bundled.js").then(
		({ default: Elk }) => new Elk(),
	);
	return engine;
}

/** Left to right or top to bottom, whichever can be shown larger. */
export async function computeLayout(
	nodes: OntologyNode[],
	edges: Edge[],
): Promise<DiagramLayout> {
	const elk = await loadEngine();
	const across = await arrange(elk, nodes, edges, "RIGHT");
	if (nodes.length > TRY_BOTH_LIMIT) return across;
	const down = await arrange(elk, nodes, edges, "DOWN");
	return down.scale > across.scale * 1.15 ? down : across;
}

async function arrange(
	elk: ELK,
	nodes: OntologyNode[],
	edges: Edge[],
	direction: "RIGHT" | "DOWN",
): Promise<DiagramLayout> {
	/** Lines meet the sides only when the graph runs sideways. */
	const heightOf = (id: string) => {
		if (direction === "DOWN") return NODE_HEIGHT;
		const incoming = edges.filter((e) => e.to === id).length;
		const outgoing = edges.filter((e) => e.from === id).length;
		return Math.max(NODE_HEIGHT, (Math.max(incoming, outgoing) + 1) * LINE_GAP);
	};
	const graph: ElkNode = {
		id: "root",
		layoutOptions: {
			"elk.algorithm": "layered",
			"elk.direction": direction,
			"elk.edgeRouting": "ORTHOGONAL",
			"elk.aspectRatio": String(FRAME),
			"elk.padding": "[top=8,left=8,bottom=8,right=8]",
			"elk.spacing.nodeNode": "28",
			"elk.spacing.edgeNode": "18",
			"elk.spacing.edgeEdge": "14",
			"elk.spacing.edgeLabel": "0",
			"elk.layered.spacing.nodeNodeBetweenLayers": "24",
			"elk.layered.spacing.edgeNodeBetweenLayers": "16",
			"elk.layered.spacing.edgeEdgeBetweenLayers": "12",
			"elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
			"elk.layered.thoroughness": "20",
		},
		children: nodes.map(({ id }) => ({
			id,
			width: NODE_WIDTH,
			height: heightOf(id),
		})),
		edges: edges.map((edge) => ({
			id: edge.id,
			sources: [edge.from],
			targets: [edge.to],
			labels: [
				{
					text: edge.label,
					// Reserves room, so that labels never sit on top of each other.
					width: edge.label.length * 6.6 + 12,
					height: 16,
					layoutOptions: {
						"elk.edgeLabels.inline": "true",
						"elk.edgeLabels.placement": "CENTER",
					},
				},
			],
		})),
	};
	const result = await elk.layout(graph);
	const { width = NODE_WIDTH, height = NODE_HEIGHT } = result;
	return {
		width,
		height,
		scale: Math.min(FRAME / width, 1 / height),
		boxes: new Map(
			result.children?.map(({ id, x = 0, y = 0, height = NODE_HEIGHT }) => [
				id,
				{ x, y, height },
			]),
		),
		routes: new Map(
			result.edges?.map((edge) => {
				const [section] = edge.sections ?? [];
				const [label] = edge.labels ?? [];
				return [
					edge.id,
					{
						points: section
							? [
									section.startPoint,
									...(section.bendPoints ?? []),
									section.endPoint,
								]
							: [],
						label: {
							x: (label?.x ?? 0) + (label?.width ?? 0) / 2,
							y: (label?.y ?? 0) + (label?.height ?? 0) / 2,
						},
					},
				];
			}),
		),
	};
}
