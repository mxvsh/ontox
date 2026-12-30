import { type Diagnostic, matchesFilter, type Section } from "@ontox/core";
import { Icon, KindMark } from "@ontox/ui";
import { useMemo } from "react";
import { Diagram } from "../diagram.tsx";
import { Page } from "../parts.tsx";
import { pageHref, selectHref, useRoute } from "../router.ts";
import { useWorkspace } from "../workspace.tsx";

/** Beyond this the preview is a blur. The Map page handles more. */
const PREVIEW_LIMIT = 40;

export function OverviewPage() {
	const { ontology, graph } = useWorkspace();
	const { params } = useRoute();

	const entities = useMemo(
		() => ontology.nodes.filter((n) => n.kind === "entity"),
		[ontology],
	);
	const relations = useMemo(
		() => ontology.edges.filter((e) => e.origin !== "field"),
		[ontology],
	);
	const start = useMemo(
		() =>
			ontology.nodes
				.filter((n) => graph.degree(n.id) > 0)
				.sort((a, b) => graph.degree(b.id) - graph.degree(a.id))
				.slice(0, 5),
		[ontology, graph],
	);
	const sections = ontology.sidebar
		.flatMap((g) => g.items)
		.filter((s) => s.type === "collection");

	return (
		<Page>
			<h1 className="text-2xl font-semibold tracking-tight">
				{ontology.title}
			</h1>
			{ontology.description && (
				<p className="mt-3 max-w-2xl text-lg text-muted">
					{ontology.description}
				</p>
			)}

			{ontology.diagnostics.length > 0 && (
				<Problems diagnostics={ontology.diagnostics} />
			)}

			{entities.length > 1 && entities.length <= PREVIEW_LIMIT && (
				<Diagram
					nodes={entities}
					edges={relations}
					selected={params.get("sel") ?? undefined}
					className="mt-8 h-[min(28rem,60vh)] rounded-lg border"
				/>
			)}

			<div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[3fr_2fr]">
				<section>
					<h2 className="mb-2 text-lg font-semibold">What's inside</h2>
					<ul className="divide-y">
						{sections.map((section) => (
							<SectionRow key={section.id} section={section} />
						))}
					</ul>
				</section>
				{start.length > 0 && (
					<section>
						<h2 className="mb-2 text-lg font-semibold">Start here</h2>
						<p className="mb-3 text-sm text-muted">
							The definitions everything else leans on.
						</p>
						<ul className="space-y-1">
							{start.map((node) => (
								<li key={node.id}>
									<a
										href={selectHref(node.id)}
										className="-mx-2 flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-sunken"
									>
										<KindMark kind={ontology.kinds[node.kind]} />
										<span className="flex-1 font-medium">{node.name}</span>
										<span className="text-sm text-faint tabular-nums">
											{graph.degree(node.id)} connections
										</span>
									</a>
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
		</Page>
	);
}

function SectionRow({ section }: { section: Section }) {
	const { ontology } = useWorkspace();
	if (section.type !== "collection") return null;
	const nodes = ontology.nodes.filter((n) => matchesFilter(n, section.filter));
	const names = nodes.slice(0, 4).map((n) => n.name);
	return (
		<li>
			<a
				href={pageHref(section.id)}
				className="group flex items-start gap-3 py-3"
			>
				<span className="mt-1 text-faint group-hover:text-accent">
					<Icon name={section.icon} />
				</span>
				<span className="min-w-0 flex-1">
					<span className="font-medium underline-offset-4 group-hover:underline">
						{section.label}
					</span>
					<span className="block truncate text-sm text-muted">
						{names.join(", ")}
						{nodes.length > names.length && ", …"}
					</span>
				</span>
				<span className="text-sm text-faint tabular-nums">{nodes.length}</span>
			</a>
		</li>
	);
}

/** Shown while editing. A built site doesn't carry these. */
function Problems({ diagnostics }: { diagnostics: Diagnostic[] }) {
	const errors = diagnostics.filter((d) => d.severity === "error").length;
	return (
		<details
			open={errors > 0}
			className="mt-6 rounded-lg border border-edge bg-surface"
		>
			<summary className="cursor-pointer px-4 py-3 font-medium">
				{diagnostics.length === 1
					? "1 thing to fix"
					: `${diagnostics.length} things to fix`}
			</summary>
			<ul className="divide-y border-t">
				{diagnostics.map((d) => (
					<li
						key={`${d.file}:${d.line}:${d.message}`}
						className="px-4 py-2.5 text-sm"
					>
						<span
							className={
								d.severity === "error" ? "text-danger" : "text-caution"
							}
						>
							{d.message}
						</span>
						<span className="block font-mono text-2xs text-faint">
							{d.file}
							{d.line && `:${d.line}`}
						</span>
					</li>
				))}
			</ul>
		</details>
	);
}
