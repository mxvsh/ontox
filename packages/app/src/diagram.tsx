import type { Edge, OntologyNode, Path } from "@ontox/core";
import { hueStyle, KindMark } from "@ontox/ui";
import clsx from "clsx";
import { Maximize, Minus, Plus } from "lucide-react";
import {
	type FocusEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import {
	type BoxPlace,
	computeLayout,
	type DiagramLayout,
	NODE_WIDTH,
	type Point,
	type Route,
} from "./layout.ts";
import { PANEL_ID } from "./panel.tsx";
import { navigate, selectHref } from "./router.ts";
import { useViewport } from "./viewport.ts";
import { useWorkspace } from "./workspace.tsx";

type Emphasis = "normal" | "strong" | "dim";

interface Drawing {
	nodes: OntologyNode[];
	edges: Edge[];
	layout: DiagramLayout;
	/** Changes with the contents, which starts over with a fresh view. */
	key: string;
}

/** Keeps the last drawing up until the next one is ready. */
function useDrawing(nodes: OntologyNode[], edges: Edge[]) {
	const [drawing, setDrawing] = useState<Drawing>();
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		let current = true;
		const ids = new Set(nodes.map((n) => n.id));
		const visible = edges.filter((e) => ids.has(e.from) && ids.has(e.to));
		computeLayout(nodes, visible).then(
			(layout) => {
				if (!current) return;
				setFailed(false);
				setDrawing({
					nodes,
					edges: visible,
					layout,
					key: [...ids, ...visible.map((e) => e.id)].join(),
				});
			},
			(error: unknown) => {
				console.error(error);
				if (current) setFailed(true);
			},
		);
		return () => {
			current = false;
		};
	}, [nodes, edges]);
	return { drawing, failed };
}

/** Boxes and labelled arrows. Selecting either opens it in the panel. */
export function Diagram({
	nodes,
	edges,
	selected,
	path,
	fullPage = false,
	className,
}: {
	/** Memoize both lists. A new one starts a new layout. */
	nodes: OntologyNode[];
	/** Edges to nodes that aren't shown are left out. */
	edges: Edge[];
	selected?: string;
	/** Highlighted, with everything else dimmed. */
	path?: Path;
	/** Scrolling moves the drawing. Elsewhere it moves the page. */
	fullPage?: boolean;
	className?: string;
}) {
	const { drawing, failed } = useDrawing(nodes, edges);
	return (
		<div className={clsx("relative isolate overflow-clip", className)}>
			{failed ? (
				<p className="grid h-full place-items-center text-sm text-muted">
					This diagram couldn't be drawn. Reload the page to try again.
				</p>
			) : (
				drawing && (
					<Canvas
						key={drawing.key}
						drawing={drawing}
						selected={selected}
						path={path}
						fullPage={fullPage}
					/>
				)
			)}
		</div>
	);
}

function Canvas({
	drawing: { nodes, edges, layout },
	selected,
	path,
	fullPage,
}: {
	drawing: Drawing;
	selected?: string;
	path?: Path;
	fullPage: boolean;
}) {
	const frame = useRef<HTMLDivElement>(null);
	const markers = useId();
	const [hovered, setHovered] = useState<string>();
	const { view, resizes, fit, reveal, zoomBy, handlers } = useViewport(
		frame,
		layout,
		fullPage,
	);

	/** The box whose lines stand out. */
	const focus = hovered ?? selected;
	const edgeEmphasis = (edge: Edge): Emphasis => {
		if (edge.id === selected) return "strong";
		if (path) return path.edges.includes(edge.id) ? "strong" : "dim";
		return edge.from === focus || edge.to === focus ? "strong" : "normal";
	};
	const nodeEmphasis = (node: OntologyNode): Emphasis => {
		if (!path) return "normal";
		return path.nodes.includes(node.id) ? "strong" : "dim";
	};

	// The panel that opens may cover what was just selected, and a resize may move it.
	useEffect(() => {
		if (resizes === 0 || !selected) return;
		const item = frame.current?.querySelector(
			`[data-id="${CSS.escape(selected)}"]`,
		);
		if (item) reveal(item, document.getElementById(PANEL_ID));
	}, [resizes, selected, reveal]);

	const onFocus = (event: FocusEvent) => {
		if (event.target.matches(":focus-visible"))
			reveal(event.target, document.getElementById(PANEL_ID));
	};

	const drawn = edges.flatMap((edge) => {
		const route = layout.routes.get(edge.id);
		return route ? [{ edge, route, emphasis: edgeEmphasis(edge) }] : [];
	});

	return (
		<>
			<div
				ref={frame}
				{...handlers}
				style={
					view && {
						backgroundImage:
							"radial-gradient(var(--line) 1px, transparent 1px)",
						backgroundSize: `${20 * view.scale}px ${20 * view.scale}px`,
						backgroundPosition: `${view.x}px ${view.y}px`,
					}
				}
				className={clsx(
					"absolute inset-0 cursor-grab overflow-clip bg-canvas select-none active:cursor-grabbing",
					// Up and down on a touch screen still scrolls a page with a diagram in it.
					fullPage ? "touch-none" : "touch-pan-y",
				)}
			>
				{view && (
					// biome-ignore lint/a11y/noStaticElementInteractions: only follows focus
					<div
						onFocus={onFocus}
						style={{
							width: layout.width,
							height: layout.height,
							transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
						}}
						className="absolute top-0 left-0 origin-top-left"
					>
						<svg
							width={layout.width}
							height={layout.height}
							className="absolute inset-0 overflow-visible"
							aria-hidden
						>
							<Markers id={markers} />
							{drawn.map((line) => (
								<Line key={line.edge.id} {...line} markers={markers} />
							))}
						</svg>
						{drawn.map((line) => (
							<Label key={line.edge.id} {...line} />
						))}
						{nodes.map((node) => {
							const place = layout.boxes.get(node.id);
							return (
								place && (
									<Box
										key={node.id}
										node={node}
										place={place}
										selected={node.id === selected}
										emphasis={nodeEmphasis(node)}
										onHover={setHovered}
									/>
								)
							);
						})}
					</div>
				)}
			</div>
			<div className="absolute bottom-3 left-3 flex flex-col divide-y overflow-hidden rounded-md border bg-surface">
				<Control label="Zoom in" onClick={() => zoomBy(1.3)}>
					<Plus size={14} aria-hidden />
				</Control>
				<Control label="Zoom out" onClick={() => zoomBy(1 / 1.3)}>
					<Minus size={14} aria-hidden />
				</Control>
				<Control label="Fit to view" onClick={fit}>
					<Maximize size={13} aria-hidden />
				</Control>
			</div>
		</>
	);
}

const open = (id: string) => navigate(selectHref(id));

function Box({
	node,
	place,
	selected,
	emphasis,
	onHover,
}: {
	node: OntologyNode;
	place: BoxPlace;
	selected: boolean;
	emphasis: Emphasis;
	onHover: (id: string | undefined) => void;
}) {
	const { ontology } = useWorkspace();
	const kind = ontology.kinds[node.kind];
	const domain = ontology.domains.find((d) => d.id === node.domain);
	return (
		<button
			type="button"
			data-id={node.id}
			aria-pressed={selected}
			onClick={() => open(node.id)}
			onPointerEnter={() => onHover(node.id)}
			onPointerLeave={() => onHover(undefined)}
			style={{
				...hueStyle(kind),
				left: place.x,
				top: place.y,
				width: NODE_WIDTH,
				height: place.height,
			}}
			className={clsx(
				"kind-line absolute flex cursor-pointer items-center gap-2 rounded-md border bg-surface px-2.5 text-left transition-[opacity,box-shadow] hover:ring-2 hover:ring-accent/40",
				selected && "ring-2 ring-accent!",
				emphasis === "strong" && !selected && "ring-2 ring-accent/50",
				emphasis === "dim" && "opacity-30 hover:opacity-100",
			)}
		>
			<KindMark kind={kind} />
			<span className="min-w-0">
				<span className="line-clamp-2 text-xs leading-tight font-semibold">
					{node.name}
				</span>
				{domain && node.name.length < 22 && (
					<span className="block truncate text-2xs leading-tight text-faint">
						{domain.name}
					</span>
				)}
			</span>
		</button>
	);
}

interface LineProps {
	edge: Edge;
	route: Route;
	emphasis: Emphasis;
}

const toPath = (points: Point[]) =>
	points.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");

function Line({
	edge,
	route,
	emphasis,
	markers,
}: LineProps & { markers: string }) {
	const d = toPath(route.points);
	const strong = emphasis === "strong";
	const marker = `${edge.origin === "extends" ? "extends" : "arrow"}${strong ? "-strong" : ""}`;
	return (
		<g opacity={emphasis === "dim" ? 0.3 : 1} fill="none">
			<path
				d={d}
				stroke={strong ? "var(--accent)" : "var(--wire)"}
				strokeWidth={strong ? 2 : 1.25}
				strokeDasharray={edge.origin === "field" ? "4 3" : undefined}
				markerEnd={`url(#${markers}${marker})`}
			/>
			{/* A wider, invisible line that is easy to hit. The label does the same for keyboards. */}
			{/* biome-ignore lint/a11y/noStaticElementInteractions: see above */}
			<path
				d={d}
				stroke="transparent"
				strokeWidth={12}
				onClick={() => open(edge.id)}
				className="cursor-pointer"
			/>
		</g>
	);
}

function Label({ edge, route, emphasis }: LineProps) {
	return (
		<button
			type="button"
			data-id={edge.id}
			onClick={() => open(edge.id)}
			style={{ left: route.label.x, top: route.label.y }}
			className={clsx(
				"absolute -translate-1/2 cursor-pointer bg-canvas px-1 font-mono text-[10px] leading-4 whitespace-nowrap hover:text-ink",
				emphasis === "strong" && "font-medium text-accent",
				emphasis === "normal" && "text-muted",
				// Only the text fades, or the line would show through.
				emphasis === "dim" && "text-muted/40",
			)}
		>
			{edge.label}
		</button>
	);
}

/** Filled for relations, hollow for supertypes, as in UML. */
const Markers = ({ id }: { id: string }) => (
	<defs>
		{(
			[
				["arrow", "var(--wire)", "none"],
				["arrow-strong", "var(--accent)", "none"],
				["extends", "var(--canvas)", "var(--wire)"],
				["extends-strong", "var(--canvas)", "var(--accent)"],
			] as const
		).map(([name, fill, stroke]) => (
			<marker
				key={name}
				id={`${id}${name}`}
				viewBox="-1 -1 12 12"
				refX="9"
				refY="5"
				markerWidth="10"
				markerHeight="10"
				markerUnits="userSpaceOnUse"
				orient="auto-start-reverse"
			>
				<path d="M0 0 10 5 0 10z" fill={fill} stroke={stroke} />
			</marker>
		))}
	</defs>
);

function Control({
	label,
	onClick,
	children,
}: {
	label: string;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			onClick={onClick}
			className="grid size-8 cursor-pointer place-items-center text-muted hover:bg-sunken hover:text-ink"
		>
			{children}
		</button>
	);
}
