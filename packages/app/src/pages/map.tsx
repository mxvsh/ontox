import { findPath, type Path } from "@ontox/core";
import { Button, Empty, KindMark, Picker, Triple } from "@ontox/ui";
import { ArrowRight, X } from "lucide-react";
import { useMemo } from "react";
import { Diagram } from "../diagram.tsx";
import { NodeLink } from "../parts.tsx";
import { paramsHref, replace, selectHref, useRoute } from "../router.ts";
import { useWorkspace } from "../workspace.tsx";

/** The whole ontology as boxes and arrows, with a tool to trace connections. */
export function MapPage({ title }: { title: string }) {
	const { ontology } = useWorkspace();
	const { params } = useRoute();
	const from = params.get("from") ?? undefined;
	const to = params.get("to") ?? undefined;
	const domain = params.get("domain") ?? undefined;
	const kindsParam = params.get("kinds");

	const kinds = useMemo(() => {
		if (kindsParam !== null) return new Set(kindsParam.split(","));
		const hasEntities = ontology.nodes.some((n) => n.kind === "entity");
		return new Set(
			hasEntities ? ["entity"] : ontology.nodes.map((n) => n.kind),
		);
	}, [kindsParam, ontology]);

	const nodes = useMemo(
		() =>
			ontology.nodes.filter(
				(n) =>
					// The ends of a traced path always show.
					n.id === from ||
					n.id === to ||
					(kinds.has(n.kind) && (!domain || n.domain === domain)),
			),
		[ontology, kinds, domain, from, to],
	);
	const path = useMemo(() => {
		if (!from || !to) return;
		const shown = new Set(nodes.map((n) => n.id));
		const edges = ontology.edges.filter(
			(e) => shown.has(e.from) && shown.has(e.to),
		);
		return findPath(edges, from, to);
	}, [ontology, nodes, from, to]);

	const items = useMemo(
		() =>
			ontology.nodes.map((n) => ({
				value: n.id,
				label: n.name,
				icon: <KindMark kind={ontology.kinds[n.kind]} size="sm" />,
			})),
		[ontology],
	);
	const presentKinds = Object.values(ontology.kinds).filter((k) =>
		ontology.nodes.some((n) => n.kind === k.id),
	);
	const set = (changes: Record<string, string | undefined>) =>
		replace(paramsHref(changes));
	const toggle = (id: string) => {
		const next = new Set(kinds);
		if (!next.delete(id)) next.add(id);
		if (next.size > 0) set({ kinds: [...next].join() });
	};

	return (
		<div className="flex h-full min-h-120 flex-col">
			<h1 className="sr-only">{title}</h1>
			<div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-5 py-3">
				<fieldset
					aria-label="Kinds to show"
					className="flex flex-wrap items-center gap-1"
				>
					{presentKinds.map((kind) => (
						<button
							key={kind.id}
							type="button"
							aria-pressed={kinds.has(kind.id)}
							onClick={() => toggle(kind.id)}
							className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-1.5 text-sm text-faint hover:text-ink aria-pressed:border-line aria-pressed:bg-surface aria-pressed:text-ink [&:not([aria-pressed=true])>span]:grayscale"
						>
							<KindMark kind={kind} size="sm" />
							{kind.plural}
						</button>
					))}
				</fieldset>
				{ontology.domains.length > 1 && (
					<Picker
						label="Domain"
						placeholder="All domains"
						className="w-40"
						items={ontology.domains.map((d) => ({
							value: d.id,
							label: d.name,
						}))}
						value={domain}
						onChange={(next) => set({ domain: next })}
					/>
				)}
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-sm text-muted">Trace a path</span>
					<Picker
						label="From"
						placeholder="From"
						className="w-40"
						items={items}
						value={from}
						onChange={(next) => set({ from: next })}
					/>
					<ArrowRight size={14} className="text-faint" aria-hidden />
					<Picker
						label="To"
						placeholder="To"
						className="w-40"
						items={items}
						value={to}
						onChange={(next) => set({ to: next })}
					/>
					{(from || to || domain) && (
						<Button
							variant="ghost"
							onClick={() =>
								set({ from: undefined, to: undefined, domain: undefined })
							}
						>
							<X size={14} aria-hidden />
							Clear
						</Button>
					)}
				</div>
			</div>
			{from && to && <PathSummary path={path} />}
			{nodes.length > 0 ? (
				<Diagram
					nodes={nodes}
					edges={ontology.edges}
					selected={params.get("sel") ?? undefined}
					path={path}
					fullPage
					className="min-h-0 flex-1"
				/>
			) : (
				<div className="p-10">
					<Empty title="Nothing to draw">
						Turn on another kind, or choose a different domain.
					</Empty>
				</div>
			)}
		</div>
	);
}

function PathSummary({ path }: { path: Path | undefined }) {
	const { graph } = useWorkspace();
	const [first] = path?.nodes ?? [];
	const start = first ? graph.get(first) : undefined;
	return (
		<div
			role="status"
			className="flex flex-wrap items-center gap-y-1 border-b bg-surface px-5 py-2.5 text-sm"
		>
			{!path || !start ? (
				<span className="text-muted">
					These two aren't connected by anything on the map. Turning on more
					kinds may reveal a link.
				</span>
			) : (
				<>
					<NodeLink node={start} />
					{path.edges.map((id, i) => {
						const edge = graph.edge(id);
						const next = graph.get(path.nodes[i + 1] ?? "");
						if (!edge || !next) return null;
						const backwards = edge.to !== next.id;
						return (
							<Triple
								key={id}
								verb={
									<a
										href={selectHref(id)}
										title={backwards ? "Points the other way" : undefined}
										className="underline-offset-4 hover:underline"
									>
										{backwards && "← "}
										{edge.label}
									</a>
								}
								object={<NodeLink node={next} />}
							/>
						);
					})}
				</>
			)}
		</div>
	);
}
