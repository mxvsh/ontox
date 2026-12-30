import { type SearchResult, search } from "@ontox/core";
import { Dialog, Icon, KindMark, Triple } from "@ontox/ui";
import { Search } from "lucide-react";
import {
	type KeyboardEvent,
	type ReactNode,
	useDeferredValue,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { navigate, pageHref, selectHref } from "./router.ts";
import { useWorkspace } from "./workspace.tsx";

export function SearchDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange} title="Search">
			<SearchBox onDone={() => onOpenChange(false)} />
		</Dialog>
	);
}

const keyOf = (result: SearchResult) =>
	result.type === "node"
		? result.node.id
		: result.type === "edge"
			? result.edge.id
			: `section:${result.section.id}`;

function SearchBox({ onDone }: { onDone: () => void }) {
	const { ontology } = useWorkspace();
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const list = useRef<HTMLDivElement>(null);
	const deferred = useDeferredValue(query);
	const results = useMemo(
		() => search(ontology, deferred),
		[ontology, deferred],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: follows the highlight
	useEffect(() => {
		list.current
			?.querySelector("[aria-selected=true]")
			?.scrollIntoView({ block: "nearest" });
	}, [active]);

	const open = (result: SearchResult | undefined) => {
		if (!result) return;
		navigate(
			result.type === "section"
				? pageHref(result.section.id)
				: selectHref(keyOf(result)),
		);
		onDone();
	};

	const onKeyDown = (event: KeyboardEvent) => {
		const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (move && results.length > 0) {
			event.preventDefault();
			setActive((i) => (i + move + results.length) % results.length);
		} else if (event.key === "Enter") {
			event.preventDefault();
			open(results[active]);
		}
	};

	return (
		<>
			<div className="flex items-center gap-2.5 border-b px-4">
				<Search size={16} className="text-faint" aria-hidden />
				<input
					role="combobox"
					aria-expanded={results.length > 0}
					aria-controls="search-results"
					aria-activedescendant={
						results[active] ? `search-${active}` : undefined
					}
					aria-label="Search the ontology"
					placeholder="Name, alias, ID or definition"
					value={query}
					onChange={(event) => {
						setQuery(event.target.value);
						setActive(0);
					}}
					onKeyDown={onKeyDown}
					className="h-12 flex-1 bg-transparent outline-none placeholder:text-faint"
				/>
			</div>
			<div
				ref={list}
				id="search-results"
				role="listbox"
				aria-label="Results"
				className="min-h-0 overflow-y-auto p-1.5 empty:hidden"
			>
				{results.map((result, i) => (
					// biome-ignore lint/a11y/useKeyWithClickEvents: the input handles keys
					<div
						key={keyOf(result)}
						id={`search-${i}`}
						role="option"
						tabIndex={-1}
						aria-selected={i === active}
						onClick={() => open(result)}
						onPointerMove={() => setActive(i)}
						className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 aria-selected:bg-sunken"
					>
						<Result result={result} />
					</div>
				))}
			</div>
			{deferred.trim() && results.length === 0 && (
				<p className="px-4 py-6 text-center text-sm text-muted">
					Nothing matches “{deferred.trim()}”.
				</p>
			)}
		</>
	);
}

function Result({ result }: { result: SearchResult }) {
	const { ontology, graph } = useWorkspace();
	if (result.type === "section")
		return (
			<Row
				mark={
					<span className="grid size-6 place-items-center text-muted">
						<Icon name={result.section.icon} size={15} />
					</span>
				}
				title={result.section.label}
				hint="Section"
			/>
		);
	if (result.type === "edge") {
		const { edge } = result;
		return (
			<Row
				mark={
					<span className="grid size-6 place-items-center text-muted">
						<Icon name="link" size={15} />
					</span>
				}
				title={
					<Triple
						subject={graph.get(edge.from)?.name}
						verb={edge.label}
						object={graph.get(edge.to)?.name}
					/>
				}
				hint="Relation"
			/>
		);
	}
	const { node, alias } = result;
	const kind = ontology.kinds[node.kind];
	return (
		<Row
			mark={<KindMark kind={kind} />}
			title={
				<>
					{node.name}
					{alias && (
						<span className="font-normal text-muted"> also {alias}</span>
					)}
				</>
			}
			detail={node.definition}
			hint={kind?.label}
		/>
	);
}

function Row({
	mark,
	title,
	detail,
	hint,
}: {
	mark: ReactNode;
	title: ReactNode;
	detail?: string;
	hint?: string;
}) {
	return (
		<>
			{mark}
			<div className="min-w-0 flex-1">
				<div className="truncate text-sm font-medium">{title}</div>
				{detail && <p className="truncate text-xs text-muted">{detail}</p>}
			</div>
			<span className="shrink-0 text-xs text-faint">{hint}</span>
		</>
	);
}
