import {
	type Attribute,
	compile,
	type Edge,
	type OntologyNode,
	type SourceRef,
	toText,
} from "@ontox/core";
import {
	Badge,
	Button,
	buttonClass,
	CopyButton,
	KindMark,
	Segmented,
	Status,
	Tabs,
	YamlCode,
} from "@ontox/ui";
import { Compass, Pencil, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { createDraft, editFile } from "./drafts.ts";
import {
	Field,
	Fields,
	NodeLink,
	RecordTable,
	Relation,
	Value,
} from "./parts.tsx";
import {
	navigate,
	pageHref,
	paramsHref,
	replace,
	selectHref,
	useRoute,
} from "./router.ts";
import { Steps } from "./steps.tsx";
import { draftVersion, useWorkspace } from "./workspace.tsx";

interface PanelTab {
	value: string;
	label: string;
	count?: number;
	content: ReactNode;
}

/** Lets diagrams keep a selected box out from under the panel. */
export const PANEL_ID = "details";

export function Panel() {
	const { graph } = useWorkspace();
	const { params } = useRoute();
	const id = params.get("sel");
	const node = id ? graph.get(id) : undefined;
	const edge = id ? graph.edge(id) : undefined;

	useEffect(() => {
		if (!id) return;
		const onKey = (event: KeyboardEvent) => {
			const typing = (event.target as HTMLElement).closest("input, textarea");
			if (event.key === "Escape" && !event.defaultPrevented && !typing)
				navigate(selectHref(undefined));
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [id]);

	if (!id) return null;
	return (
		<aside
			id={PANEL_ID}
			aria-label="Details"
			className="fixed inset-y-0 right-0 z-30 flex w-[min(27rem,100vw)] flex-col border-l bg-surface max-xl:shadow-float xl:static xl:z-auto xl:shrink-0"
		>
			{node ? (
				<NodeDetails key={node.id} node={node} />
			) : edge ? (
				<EdgeDetails key={edge.id} edge={edge} />
			) : (
				<Header title="Not in this version">
					<p className="mt-2 text-sm text-muted">
						<code className="font-mono text-xs">{id}</code> doesn't exist in the
						version you're looking at. It may have been renamed or removed.
					</p>
				</Header>
			)}
		</aside>
	);
}

function Header({
	mark,
	title,
	actions,
	children,
}: {
	mark?: ReactNode;
	title: string;
	actions?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<header className="shrink-0 px-5 pt-4 pb-3">
			<div className="flex items-start gap-3">
				{mark}
				<h2 className="min-w-0 flex-1 pt-1 text-lg font-semibold break-words">
					{title}
				</h2>
				<div className="-mr-2 flex">
					{actions}
					<a
						href={selectHref(undefined)}
						aria-label="Close details"
						className={buttonClass({ variant: "ghost", icon: true })}
					>
						<X size={16} aria-hidden />
					</a>
				</div>
			</div>
			{children}
		</header>
	);
}

function DetailTabs({ tabs }: { tabs: PanelTab[] }) {
	const { params } = useRoute();
	const wanted = params.get("tab");
	const current = tabs.find((t) => t.value === wanted) ?? tabs[0];
	if (!current) return null;
	return (
		<Tabs
			value={current.value}
			onChange={(tab) => replace(paramsHref({ tab }))}
			tabs={tabs}
		>
			{current.content}
		</Tabs>
	);
}

/** Tabs without content are left out. */
const tab = (
	value: string,
	label: string,
	count: number,
	content: ReactNode,
): PanelTab[] => (count > 0 ? [{ value, label, count, content }] : []);

function NodeDetails({ node }: { node: OntologyNode }) {
	const { ontology, graph } = useWorkspace();
	const kind = ontology.kinds[node.kind];
	const inherited = graph.inheritedAttributes(node.id);
	const outgoing = graph
		.outgoing(node.id)
		.filter((e) => e.origin !== "extends");
	const incoming = graph
		.incoming(node.id)
		.filter((e) => e.origin !== "extends");
	const inheritedRelations = graph.inheritedRelations(node.id);

	return (
		<>
			<Header
				mark={<KindMark kind={kind} size="lg" />}
				title={node.name}
				actions={
					<a
						href={pageHref(`explorer/${node.id}`)}
						aria-label="Open in Architecture Explorer"
						title="Open in Architecture Explorer"
						className={buttonClass({ variant: "ghost", icon: true })}
					>
						<Compass size={16} aria-hidden />
					</a>
				}
			/>
			<DetailTabs
				tabs={[
					{ value: "about", label: "About", content: <About node={node} /> },
					...tab(
						"steps",
						"Steps",
						node.steps.length,
						<Steps steps={node.steps} />,
					),
					...tab(
						"attributes",
						"Attributes",
						node.attributes.length + inherited.length,
						<Attributes own={node.attributes} inherited={inherited} />,
					),
					...tab(
						"relations",
						"Relations",
						outgoing.length + incoming.length + inheritedRelations.length,
						<div className="space-y-6">
							<RelationList title="Outgoing" edges={outgoing} hide="from" />
							<RelationList title="Incoming" edges={incoming} hide="to" />
							<RelationList
								title="Inherited"
								edges={inheritedRelations.map((r) => r.item)}
							/>
						</div>,
					),
					...tab(
						"rules",
						"Rules",
						node.rules.length,
						<Rules rules={node.rules} />,
					),
					...tab(
						"data",
						"Data",
						node.examples.length,
						<RecordTable records={node.examples} />,
					),
					{
						value: "source",
						label: "Source",
						content: <Source source={node.source} compiled={node} />,
					},
				]}
			/>
		</>
	);
}

function About({ node }: { node: OntologyNode }) {
	const { ontology, graph } = useWorkspace();
	const domain = ontology.domains.find((d) => d.id === node.domain);
	const supertypes = node.extends.flatMap((id) => graph.get(id) ?? []);
	const subtypes = graph.subtypes(node.id);
	return (
		<div className="space-y-6">
			{node.definition ? (
				<p>{node.definition}</p>
			) : (
				<p className="text-muted">No definition yet.</p>
			)}
			<dl className="space-y-3">
				<Field label="Kind">{ontology.kinds[node.kind]?.label}</Field>
				{node.status && (
					<Field label="Status">
						<Status value={node.status} />
					</Field>
				)}
				{domain && <Field label="Domain">{domain.name}</Field>}
				{node.aliases.length > 0 && (
					<Field label="Also called">{node.aliases.join(", ")}</Field>
				)}
				{node.tags.length > 0 && (
					<Field label="Tags">{node.tags.join(", ")}</Field>
				)}
				{supertypes.length > 0 && (
					<Field label="Is a kind of">
						<NodeList nodes={supertypes} />
					</Field>
				)}
				{subtypes.length > 0 && (
					<Field label="Subtypes">
						<NodeList nodes={subtypes} />
					</Field>
				)}
			</dl>
			{Object.keys(node.fields).length > 0 && (
				<div className="border-t pt-5">
					<Fields fields={node.fields} />
				</div>
			)}
			{node.questions.length > 0 && (
				<section className="border-t pt-5">
					<h3 className="mb-2 text-sm font-semibold">Open questions</h3>
					<ul className="space-y-2 text-sm">
						{node.questions.map((question) => (
							<li key={question} className="border-l-2 border-caution pl-3">
								{question}
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	);
}

const NodeList = ({ nodes }: { nodes: OntologyNode[] }) => (
	<div className="flex flex-wrap gap-x-3 gap-y-1">
		{nodes.map((n) => (
			<NodeLink key={n.id} node={n} />
		))}
	</div>
);

function Attributes({
	own,
	inherited,
}: {
	own: Attribute[];
	inherited: { item: Attribute; from: OntologyNode }[];
}) {
	const groups = Map.groupBy(inherited, (i) => i.from);
	return (
		<div className="space-y-6">
			{own.length > 0 && (
				<ul className="divide-y">
					{own.map((attribute) => (
						<AttributeRow key={attribute.name} attribute={attribute} />
					))}
				</ul>
			)}
			{[...groups].map(([from, items]) => (
				<section key={from.id}>
					<h3 className="mb-1 flex items-center gap-1.5 text-sm text-muted">
						Inherited from <NodeLink node={from} />
					</h3>
					<ul className="divide-y">
						{items.map(({ item }) => (
							<AttributeRow key={item.name} attribute={item} />
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

function AttributeRow({ attribute }: { attribute: Attribute }) {
	const { graph } = useWorkspace();
	const { name, type, required, sensitive, notes, extra } = attribute;
	const typeNode = graph.find(type);
	return (
		<li className="py-2.5 first:pt-0">
			<div className="flex flex-wrap items-center gap-2">
				<code className="font-mono text-xs font-medium">{name}</code>
				{typeNode ? (
					<NodeLink node={typeNode} className="text-xs" />
				) : (
					type && <span className="text-xs text-muted">{type}</span>
				)}
				<span className="ml-auto flex gap-1">
					{required && <Badge>Required</Badge>}
					{sensitive && <Badge tone="danger">Sensitive</Badge>}
				</span>
			</div>
			{notes && <p className="mt-1 text-sm text-muted">{notes}</p>}
			{Object.keys(extra).length > 0 && (
				<div className="mt-2">
					<Fields fields={extra} />
				</div>
			)}
		</li>
	);
}

function RelationList({
	title,
	edges,
	hide,
}: {
	title: string;
	edges: Edge[];
	hide?: "from" | "to";
}) {
	if (edges.length === 0) return null;
	return (
		<section>
			<h3 className="mb-1 text-sm font-semibold">{title}</h3>
			<ul className="divide-y">
				{edges.map((edge) => (
					<li key={edge.id} className="py-2.5 text-sm">
						<Relation
							edge={edge}
							hide={hide}
							className={hide === "from" ? "-ml-1.5" : undefined}
						/>
						{(edge.definition || edge.cardinality) && (
							<p className="mt-1 text-muted">
								{edge.definition}{" "}
								{edge.cardinality && (
									<span className="text-faint">({edge.cardinality})</span>
								)}
							</p>
						)}
					</li>
				))}
			</ul>
		</section>
	);
}

const Rules = ({ rules }: { rules: string[] }) => (
	<ol className="space-y-3 text-sm">
		{rules.map((rule, i) => (
			<li key={rule} className="flex gap-3">
				<span className="w-4 shrink-0 text-right text-faint tabular-nums">
					{i + 1}
				</span>
				{rule}
			</li>
		))}
	</ol>
);

function EdgeDetails({ edge }: { edge: Edge }) {
	const { graph } = useWorkspace();
	const from = graph.get(edge.from);
	const to = graph.get(edge.to);
	return (
		<>
			<Header title={`${from?.name} ${edge.label} ${to?.name}`} />
			<DetailTabs
				tabs={[
					{
						value: "about",
						label: "About",
						content: (
							<div className="space-y-6">
								<Relation edge={edge} className="text-sm" />
								<p className={edge.definition ? undefined : "text-muted"}>
									{edge.definition ??
										(edge.origin === "field"
											? `Found in a field of ${from?.name}, so it has no definition of its own.`
											: edge.origin === "extends"
												? `${from?.name} is a kind of ${to?.name} and inherits its attributes and relations.`
												: "No definition yet.")}
								</p>
								<dl className="space-y-3">
									{edge.cardinality && (
										<Field label="Cardinality">{edge.cardinality}</Field>
									)}
									{edge.owner && (
										<Field label="Owner">
											<Value value={edge.owner} />
										</Field>
									)}
								</dl>
								{Object.keys(edge.fields).length > 0 && (
									<Fields fields={edge.fields} />
								)}
							</div>
						),
					},
					...tab(
						"rules",
						"Rules",
						edge.rules.length,
						<Rules rules={edge.rules} />,
					),
					...tab(
						"data",
						"Data",
						edge.examples.length,
						<RecordTable records={edge.examples} />,
					),
					{
						value: "source",
						label: "Source",
						content: <Source source={edge.source} compiled={edge} />,
					},
				]}
			/>
		</>
	);
}

function Source({
	source,
	compiled,
}: {
	source: SourceRef;
	compiled: OntologyNode | Edge;
}) {
	const { ontology, draft } = useWorkspace();
	const [format, setFormat] = useState<"yaml" | "json">("yaml");
	const [editing, setEditing] = useState(false);
	const file = ontology.sources[source.file] ?? "";

	if (editing)
		return (
			<Editor
				file={source.file}
				text={file}
				draftId={draft?.id}
				onClose={() => setEditing(false)}
			/>
		);

	const yaml = dedent(
		file.split("\n").slice(source.line - 1, source.endLine),
	).join("\n");
	const json = JSON.stringify(compiled, null, 2);
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					label="Format"
					value={format}
					onChange={setFormat}
					options={[
						{ value: "yaml", label: "YAML" },
						{ value: "json", label: "JSON" },
					]}
				/>
				<span className="ml-auto flex gap-2">
					<CopyButton text={format === "yaml" ? yaml : json} />
					{/* Published versions are a record of the past, so they can't be edited. */}
					{!ontology.version && (
						<Button onClick={() => setEditing(true)}>
							<Pencil size={14} aria-hidden />
							Edit
						</Button>
					)}
				</span>
			</div>
			<p className="font-mono text-2xs break-all text-muted">
				{source.file}:{source.line}
			</p>
			{format === "yaml" ? (
				<YamlCode text={yaml} firstLine={source.line} />
			) : (
				<pre className="overflow-x-auto rounded-lg border bg-canvas p-3 font-mono text-xs leading-5">
					{json}
				</pre>
			)}
		</div>
	);
}

/** The slice of a longer file, moved to the left edge. */
function dedent(lines: string[]): string[] {
	const indents = lines
		.filter((line) => line.trim())
		// The first line of a list item starts with "- ", which counts as indent.
		.map((line) => line.match(/^\s*/)?.[0].length ?? 0);
	const indent = Math.min(...indents, 80);
	return lines.map((line) => line.slice(indent));
}

function Editor({
	file,
	text,
	draftId,
	onClose,
}: {
	file: string;
	text: string;
	draftId: string | undefined;
	onClose: () => void;
}) {
	const { official } = useWorkspace();
	const [value, setValue] = useState(text);
	const [error, setError] = useState<string>();

	const save = () => {
		const [problem] = compile({ [file]: value }).diagnostics.filter(
			(d) => d.code === "invalid-yaml",
		);
		if (problem) {
			setError(
				`${problem.line ? `Line ${problem.line}: ` : ""}${toText(problem.message)}`,
			);
			return;
		}
		const id = draftId ?? createDraft().id;
		editFile(id, file, official.sources[file] ?? "", value);
		onClose();
		if (!draftId) navigate(paramsHref({ v: draftVersion(id) }));
	};

	return (
		<div className="flex h-full min-h-80 flex-col gap-3">
			<label
				htmlFor="ontox-editor"
				className="font-mono text-2xs break-all text-muted"
			>
				{file}
			</label>
			<textarea
				id="ontox-editor"
				value={value}
				onChange={(event) => {
					setValue(event.target.value);
					setError(undefined);
				}}
				spellCheck={false}
				className="min-h-0 flex-1 resize-none rounded-lg border border-edge bg-canvas p-3 font-mono text-xs leading-5"
			/>
			{error && (
				<p role="alert" className="text-sm text-danger">
					{error}
				</p>
			)}
			<div className="flex items-center gap-2">
				<Button variant="solid" onClick={save} disabled={value === text}>
					{draftId ? "Save to draft" : "Save as new draft"}
				</Button>
				<Button variant="ghost" onClick={onClose}>
					Cancel
				</Button>
			</div>
			<p className="text-xs text-muted">
				Drafts stay in this browser. The official version doesn't change.
			</p>
		</div>
	);
}
