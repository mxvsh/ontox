import {
	type CollectionSection,
	fieldOf,
	groupNodes,
	matchesFilter,
	type OntologyNode,
	titleize,
	toText,
	type View,
} from "@ontox/core";
import { Empty, inputClass, KindMark, Segmented, Status } from "@ontox/ui";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { Diagram } from "../diagram.tsx";
import { NodeLink, Page, PageHeader, Table, td, Value } from "../parts.tsx";
import { paramsHref, replace, selectHref, useRoute } from "../router.ts";
import { Steps } from "../steps.tsx";
import { useWorkspace } from "../workspace.tsx";

/** Any set of definitions: a kind, or whatever a filter in the config selects. */
export function CollectionPage({ section }: { section: CollectionSection }) {
	const { ontology, graph } = useWorkspace();
	const { params } = useRoute();
	const [query, setQuery] = useState("");
	const group = params.get("group");
	const selected = params.get("sel") ?? undefined;

	const all = useMemo(
		() => ontology.nodes.filter((n) => matchesFilter(n, section.filter)),
		[ontology, section.filter],
	);
	const nodes = useMemo(() => {
		const text = query.trim().toLowerCase();
		return all.filter(
			(n) =>
				(!group ||
					matchesFilter(n, { [section.groupBy ?? "domain"]: group })) &&
				(!text ||
					[n.name, n.definition, ...n.aliases].some((part) =>
						part?.toLowerCase().includes(text),
					)),
		);
	}, [all, group, query, section.groupBy]);

	const views: View[] = [
		"list",
		"table",
		"cards",
		...(all.some((n) => graph.degree(n.id) > 0) ? ["diagram" as const] : []),
		...(all.some((n) => n.steps.length > 0) ? ["steps" as const] : []),
	];
	const wanted = (params.get("view") ?? section.view) as View;
	const view = views.includes(wanted) ? wanted : "list";

	const domain = ontology.domains.find((d) => d.id === group);
	const groups =
		section.groupBy && !group && view !== "diagram"
			? groupNodes(ontology, nodes, section.groupBy)
			: [{ key: undefined, label: "", nodes }];

	return (
		<Page>
			<PageHeader
				title={domain?.name ?? group ?? section.label}
				actions={
					<>
						<input
							type="search"
							aria-label={`Filter ${section.label}`}
							placeholder="Filter"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							className={clsx(inputClass, "w-40!")}
						/>
						<Segmented
							label="View"
							value={view}
							onChange={(next) => replace(paramsHref({ view: next }))}
							options={views.map((v) => ({ value: v, label: titleize(v) }))}
						/>
					</>
				}
			>
				{domain?.definition}
			</PageHeader>
			{nodes.length === 0 ? (
				<Empty
					title={query ? `Nothing matches “${query}”` : "Nothing here yet"}
				>
					{query
						? "Try a shorter word, or search the whole ontology instead."
						: "Definitions that belong here will show up as soon as you add them."}
				</Empty>
			) : view === "diagram" ? (
				<Diagram
					nodes={nodes}
					edges={ontology.edges}
					selected={selected}
					className="h-[min(38rem,70vh)] rounded-lg border"
				/>
			) : (
				<div className="space-y-10">
					{groups.map((g) => (
						<section key={g.key ?? "all"}>
							{groups.length > 1 && <GroupHeading label={g.label} id={g.key} />}
							<NodesView
								view={view}
								nodes={g.nodes}
								selected={selected}
								section={section}
							/>
						</section>
					))}
				</div>
			)}
		</Page>
	);
}

function GroupHeading({ label, id }: { label: string; id?: string }) {
	const { ontology } = useWorkspace();
	const definition = ontology.domains.find((d) => d.id === id)?.definition;
	return (
		<div className="mb-3 flex flex-wrap items-baseline gap-x-3">
			<h2 className="text-lg font-semibold">{label}</h2>
			{definition && <p className="text-sm text-muted">{definition}</p>}
		</div>
	);
}

interface ViewProps {
	nodes: OntologyNode[];
	selected?: string;
	section: CollectionSection;
}

function NodesView({ view, ...props }: ViewProps & { view: View }) {
	switch (view) {
		case "table":
			return <TableView {...props} />;
		case "cards":
			return <CardsView {...props} />;
		case "steps":
			return <StepsView {...props} />;
		default:
			return <ListView {...props} />;
	}
}

function ListView({ nodes, selected }: ViewProps) {
	const { ontology } = useWorkspace();
	return (
		<ul className="divide-y rounded-lg border bg-surface">
			{nodes.map((node) => (
				<li key={node.id} className="group">
					<a
						href={selectHref(node.id)}
						aria-current={node.id === selected ? "true" : undefined}
						className="flex items-start gap-3 px-4 py-3 transition-colors group-first:rounded-t-[calc(var(--radius-lg)-1px)] group-last:rounded-b-[calc(var(--radius-lg)-1px)] hover:bg-canvas aria-[current]:bg-wash"
					>
						<KindMark kind={ontology.kinds[node.kind]} />
						<span className="min-w-0 flex-1">
							<span className="font-medium">{node.name}</span>
							{node.aliases.length > 0 && (
								<span className="ml-2 text-sm text-faint">
									{node.aliases.join(", ")}
								</span>
							)}
							<span className="block text-sm text-muted">
								{node.definition ?? "No definition yet."}
							</span>
						</span>
						{node.status && <Status value={node.status} />}
					</a>
				</li>
			))}
		</ul>
	);
}

/** Custom fields most of the rows have, so that new kinds get useful columns. */
function commonFields(nodes: OntologyNode[]): string[] {
	const counts = new Map<string, number>();
	for (const node of nodes)
		for (const [key, value] of Object.entries(node.fields)) {
			const short = [value].flat().every((v) => (toText(v)?.length ?? 99) < 48);
			if (short) counts.set(key, (counts.get(key) ?? 0) + 1);
		}
	return [...counts]
		.filter(([, count]) => count >= nodes.length / 2)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 3)
		.map(([key]) => key);
}

function TableView({ nodes, selected, section }: ViewProps) {
	const fields = commonFields(nodes);
	const showStatus = nodes.some((n) => n.status);
	const sensitive = section.filter.sensitive === true;
	return (
		<Table
			columns={[
				"Name",
				sensitive ? "Sensitive attributes" : "Definition",
				...fields.map(titleize),
				...(showStatus ? ["Status"] : []),
			]}
		>
			{nodes.map((node) => (
				<tr key={node.id} className={clsx(node.id === selected && "bg-wash")}>
					<td className={clsx(td, "min-w-40")}>
						<NodeLink node={node} />
					</td>
					<td className={clsx(td, "min-w-56 text-muted")}>
						{sensitive ? (
							<span className="flex flex-wrap gap-x-3 font-mono text-xs leading-5">
								{node.attributes
									.filter((a) => a.sensitive)
									.map((a) => (
										<span key={a.name}>{a.name}</span>
									))}
							</span>
						) : (
							node.definition
						)}
					</td>
					{fields.map((key) => (
						<td key={key} className={td}>
							<Value value={fieldOf(node, key)} />
						</td>
					))}
					{showStatus && (
						<td className={td}>
							{node.status && <Status value={node.status} />}
						</td>
					)}
				</tr>
			))}
		</Table>
	);
}

function CardsView({ nodes, selected }: ViewProps) {
	const { ontology, graph } = useWorkspace();
	return (
		<ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
			{nodes.map((node) => (
				<li key={node.id}>
					<a
						href={selectHref(node.id)}
						aria-current={node.id === selected ? "true" : undefined}
						className="flex h-full flex-col gap-2.5 rounded-lg border bg-surface p-4 transition-colors hover:border-edge aria-[current]:border-accent"
					>
						<span className="flex items-center gap-2.5">
							<KindMark kind={ontology.kinds[node.kind]} />
							<span className="min-w-0 flex-1 font-medium">{node.name}</span>
							{node.status && <Status value={node.status} />}
						</span>
						<span className="flex-1 text-sm text-muted">
							{node.definition ?? "No definition yet."}
						</span>
						<span className="text-xs text-faint">
							{graph.degree(node.id)} connections
						</span>
					</a>
				</li>
			))}
		</ul>
	);
}

function StepsView({ nodes }: ViewProps) {
	return (
		<div className="grid gap-4 lg:grid-cols-2">
			{nodes.map((node) => (
				<article key={node.id} className="rounded-lg border bg-surface p-5">
					<header className="mb-5">
						<div className="flex items-center justify-between gap-3">
							<h3 className="text-base font-semibold">
								<NodeLink node={node} mark={false} />
							</h3>
							{node.status && <Status value={node.status} />}
						</div>
						<p className="text-sm text-muted">{node.definition}</p>
					</header>
					{node.steps.length > 0 ? (
						<Steps steps={node.steps} />
					) : (
						<p className="text-sm text-muted">No steps yet.</p>
					)}
				</article>
			))}
		</div>
	);
}
