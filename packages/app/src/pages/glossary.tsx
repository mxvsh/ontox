import type { OntologyNode } from "@ontox/core";
import { Empty, inputClass } from "@ontox/ui";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { NodeLink, Page, PageHeader } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

interface Entry {
	term: string;
	node: OntologyNode;
	alias: boolean;
}

/** Every name and alias in the ontology, whatever its kind. */
export function GlossaryPage({ title }: { title: string }) {
	const { ontology } = useWorkspace();
	const [query, setQuery] = useState("");

	const letters = useMemo(() => {
		const text = query.trim().toLowerCase();
		const entries = ontology.nodes
			.flatMap((node): Entry[] => [
				{ term: node.name, node, alias: false },
				...node.aliases.map((term) => ({ term, node, alias: true })),
			])
			.filter(
				({ term, node }) =>
					!text ||
					term.toLowerCase().includes(text) ||
					node.definition?.toLowerCase().includes(text),
			)
			.sort((a, b) => a.term.localeCompare(b.term));
		return [
			...Map.groupBy(entries, (e) => {
				const letter = e.term.charAt(0).toUpperCase();
				return /\p{L}/u.test(letter) ? letter : "#";
			}),
		];
	}, [ontology, query]);

	return (
		<Page>
			<PageHeader
				title={title}
				actions={
					<input
						type="search"
						aria-label="Filter the glossary"
						placeholder="Filter"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						className={clsx(inputClass, "w-52!")}
					/>
				}
			>
				Every term with its definition, including other names people use.
			</PageHeader>
			{letters.length === 0 && <Empty title={`Nothing matches “${query}”`} />}
			{letters.map(([letter, entries]) => (
				<section
					key={letter}
					className="grid grid-cols-[2.5rem_1fr] border-t py-5"
				>
					<h2 className="text-lg font-semibold text-faint">{letter}</h2>
					<dl className="space-y-4">
						{entries.map(({ term, node, alias }) => (
							<div
								key={`${term}-${node.id}`}
								className="grid gap-x-6 sm:grid-cols-[13rem_1fr]"
							>
								<dt>
									<NodeLink node={node}>{term}</NodeLink>
								</dt>
								<dd className="text-muted">
									{alias ? (
										<>
											See <NodeLink node={node} mark={false} />
										</>
									) : (
										(node.definition ?? "No definition yet.")
									)}
								</dd>
							</div>
						))}
					</dl>
				</section>
			))}
		</Page>
	);
}
