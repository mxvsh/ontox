import {
	type Edge,
	humanize,
	isRecord,
	type OntologyNode,
	titleize,
	toText,
} from "@ontox/core";
import { KindMark, Triple } from "@ontox/ui";
import clsx from "clsx";
import type { ReactNode } from "react";
import { selectHref } from "./router.ts";
import { useWorkspace } from "./workspace.tsx";

/** A definition's name. Opens it in the panel. */
export function NodeLink({
	node,
	mark = true,
	className,
	children,
}: {
	node: OntologyNode;
	mark?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	const { ontology } = useWorkspace();
	return (
		<a
			href={selectHref(node.id)}
			className={clsx(
				"inline-flex min-w-0 items-center gap-1.5 font-medium underline-offset-4 hover:underline",
				className,
			)}
		>
			{mark && <KindMark kind={ontology.kinds[node.kind]} size="sm" />}
			<span className="min-w-0 break-words">{children ?? node.name}</span>
		</a>
	);
}

/** A relation as a sentence. Either end can be left out when it's obvious. */
export function Relation({
	edge,
	hide,
	className,
}: {
	edge: Edge;
	hide?: "from" | "to";
	className?: string;
}) {
	const { graph } = useWorkspace();
	const from = graph.get(edge.from);
	const to = graph.get(edge.to);
	return (
		<Triple
			className={className}
			subject={hide !== "from" && from && <NodeLink node={from} />}
			verb={
				<a
					href={selectHref(edge.id)}
					className="underline-offset-4 hover:text-ink hover:underline"
				>
					{edge.label}
				</a>
			}
			object={hide !== "to" && to && <NodeLink node={to} />}
		/>
	);
}

/** Any YAML value. Names of other definitions become links. */
export function Value({ value }: { value: unknown }) {
	const { graph } = useWorkspace();
	if (value === null || value === undefined)
		return <span className="text-faint">—</span>;
	if (typeof value === "boolean") return value ? "Yes" : "No";
	if (Array.isArray(value)) {
		const short = value.every((v) => (toText(v)?.length ?? 99) < 32);
		return (
			<ul
				className={clsx(
					short ? "flex flex-wrap gap-x-3 gap-y-1" : "list-disc space-y-1 pl-4",
				)}
			>
				{value.map((item, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: values have no identity
					<li key={i}>
						<Value value={item} />
					</li>
				))}
			</ul>
		);
	}
	if (isRecord(value)) return <Fields fields={value} />;
	const text = String(value);
	const node = graph.find(value);
	if (node) return <NodeLink node={node} />;
	if (/^https?:\/\/\S+$/.test(text))
		return (
			<a
				href={text}
				target="_blank"
				rel="noreferrer"
				className="break-all text-accent underline underline-offset-4"
			>
				{text}
			</a>
		);
	return <span className="break-words">{text}</span>;
}

export function Fields({ fields }: { fields: Record<string, unknown> }) {
	return (
		<dl className="space-y-3">
			{Object.entries(fields).map(([key, value]) => (
				<Field key={key} label={titleize(key)}>
					<Value value={value} />
				</Field>
			))}
		</dl>
	);
}

export function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="grid grid-cols-[7.5rem_1fr] gap-3 text-sm">
			<dt className="text-muted">{label}</dt>
			<dd className="min-w-0">{children}</dd>
		</div>
	);
}

export function PageHeader({
	title,
	children,
	actions,
}: {
	title: string;
	/** One or two sentences below the title. */
	children?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
			<div className="min-w-0">
				<h1 className="text-xl font-semibold tracking-tight">{title}</h1>
				{children && (
					<div className="mt-1 max-w-2xl text-muted">{children}</div>
				)}
			</div>
			{actions && (
				<div className="flex flex-wrap items-center gap-2">{actions}</div>
			)}
		</header>
	);
}

export const Page = ({ children }: { children: ReactNode }) => (
	<div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10">{children}</div>
);

export const th = "h-9 px-3 text-left text-xs font-medium text-muted";
export const td = "px-3 py-2.5 align-top text-sm";

export function Table({
	columns,
	children,
}: {
	columns: string[];
	children: ReactNode;
}) {
	return (
		<div className="overflow-x-auto rounded-lg border bg-surface">
			<table className="w-full border-collapse">
				<thead className="border-b">
					<tr>
						{columns.map((column) => (
							<th key={column} className={th}>
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="divide-y">{children}</tbody>
			</table>
		</div>
	);
}

/** Records that may not all have the same keys. */
export function RecordTable({ records }: { records: unknown[] }) {
	const rows = records.filter(isRecord);
	const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
	const loose = records.filter((r) => !isRecord(r));
	return (
		<div className="space-y-3">
			{rows.length > 0 && (
				<Table columns={columns.map(humanize)}>
					{rows.map((row, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: records have no identity
						<tr key={i}>
							{columns.map((column) => (
								<td key={column} className={td}>
									<Value value={row[column]} />
								</td>
							))}
						</tr>
					))}
				</Table>
			)}
			{loose.length > 0 && <Value value={loose} />}
		</div>
	);
}
