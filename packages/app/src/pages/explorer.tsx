import type { Edge, OntologyNode } from "@ontox/core";
import { KindMark, Picker, Status } from "@ontox/ui";
import { useMemo } from "react";
import { Diagram } from "../diagram.tsx";
import { Page, PageHeader, Relation } from "../parts.tsx";
import { navigate, pageHref, useRoute } from "../router.ts";
import { useWorkspace } from "../workspace.tsx";

/** One subject and everything linked to it. */
export function ExplorerPage({ title }: { title: string }) {
	const { ontology, graph } = useWorkspace();
	const { path } = useRoute();
	const [section = "explorer", ...rest] = path.split("/");
	const subject = graph.get(rest.join("/"));

	const items = useMemo(
		() =>
			ontology.nodes.map((n) => ({
				value: n.id,
				label: n.name,
				icon: <KindMark kind={ontology.kinds[n.kind]} size="sm" />,
			})),
		[ontology],
	);
	const popular = useMemo(
		() =>
			ontology.nodes
				.toSorted((a, b) => graph.degree(b.id) - graph.degree(a.id))
				.slice(0, 12),
		[ontology, graph],
	);
	const picker = (
		<Picker
			label="Subject"
			placeholder="Pick a subject"
			className="w-64"
			items={items}
			value={subject?.id}
			onChange={(id) => id && navigate(pageHref(`${section}/${id}`))}
		/>
	);

	if (subject)
		return (
			<Page>
				<div className="mb-6">{picker}</div>
				<Subject key={subject.id} node={subject} />
			</Page>
		);
	return (
		<Page>
			<PageHeader title={title} actions={picker}>
				Pick a subject to see everything linked to it on one page.
			</PageHeader>
			<ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
				{popular.map((node) => (
					<li key={node.id}>
						<a
							href={pageHref(`${section}/${node.id}`)}
							className="flex items-center gap-2.5 rounded-lg border bg-surface p-3 hover:border-edge"
						>
							<KindMark kind={ontology.kinds[node.kind]} />
							<span className="min-w-0 flex-1 truncate font-medium">
								{node.name}
							</span>
							<span className="text-xs text-faint tabular-nums">
								{graph.degree(node.id)}
							</span>
						</a>
					</li>
				))}
			</ul>
		</Page>
	);
}

function Subject({ node }: { node: OntologyNode }) {
	const { ontology, graph } = useWorkspace();
	const { params } = useRoute();

	const { neighbours, edges, groups } = useMemo(() => {
		const edges = [
			...new Set([...graph.outgoing(node.id), ...graph.incoming(node.id)]),
		];
		const otherEnd = (edge: Edge) =>
			graph.get(edge.from === node.id ? edge.to : edge.from) ?? node;
		return {
			edges,
			neighbours: [...new Set([node, ...edges.map(otherEnd)])],
			groups: [...Map.groupBy(edges, (e) => otherEnd(e).kind)],
		};
	}, [graph, node]);

	return (
		<>
			<header className="mb-6 flex items-start gap-4">
				<KindMark kind={ontology.kinds[node.kind]} size="lg" />
				<div>
					<div className="flex flex-wrap items-center gap-x-3">
						<h1 className="text-xl font-semibold tracking-tight">
							{node.name}
						</h1>
						{node.status && <Status value={node.status} />}
					</div>
					<p className="mt-1 max-w-2xl text-muted">{node.definition}</p>
				</div>
			</header>
			{edges.length === 0 ? (
				<p className="text-muted">Nothing links to {node.name} yet.</p>
			) : (
				<>
					<Diagram
						nodes={neighbours}
						edges={edges}
						selected={params.get("sel") ?? node.id}
						className="h-[min(26rem,55vh)] rounded-lg border"
					/>
					<div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
						{groups.map(([kind, list]) => (
							<section key={kind}>
								<h2 className="mb-1 font-semibold">
									{ontology.kinds[kind]?.plural}
								</h2>
								<ul className="divide-y text-sm">
									{list.map((edge) => (
										<li key={edge.id} className="py-2">
											<Relation edge={edge} />
										</li>
									))}
								</ul>
							</section>
						))}
					</div>
				</>
			)}
		</>
	);
}
