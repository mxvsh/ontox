import { Empty, inputClass, Segmented } from "@ontox/ui";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { NodeLink, Page, PageHeader, Table, td } from "../parts.tsx";
import { selectHref, useRoute } from "../router.ts";
import { useWorkspace } from "../workspace.tsx";

export function RelationshipsPage({ title }: { title: string }) {
	const { ontology, graph } = useWorkspace();
	const selected = useRoute().params.get("sel");
	const [query, setQuery] = useState("");
	const [scope, setScope] = useState<"declared" | "all">("declared");

	const edges = useMemo(() => {
		const words = query.trim().toLowerCase().split(/\s+/);
		return ontology.edges.filter((edge) => {
			if (scope === "declared" && edge.origin === "field") return false;
			const text = [
				graph.get(edge.from)?.name,
				edge.label,
				graph.get(edge.to)?.name,
				edge.definition,
			]
				.join(" ")
				.toLowerCase();
			return words.every((word) => text.includes(word));
		});
	}, [ontology, graph, query, scope]);

	return (
		<Page>
			<PageHeader
				title={title}
				actions={
					<>
						<input
							type="search"
							aria-label="Search relationships"
							placeholder="Try “booking customer”"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							className={clsx(inputClass, "w-52!")}
						/>
						<Segmented
							label="Which relationships"
							value={scope}
							onChange={setScope}
							options={[
								{ value: "declared", label: "Declared" },
								{ value: "all", label: "All links" },
							]}
						/>
					</>
				}
			>
				{scope === "declared"
					? "Relations written as such, and supertypes. Each one reads as a sentence."
					: "Every link, including those found in custom fields and steps."}
			</PageHeader>
			{edges.length === 0 ? (
				<Empty
					title={query ? `Nothing matches “${query}”` : "No relations yet"}
				>
					{query
						? "Words can match either end, the verb or the definition."
						: "Add `relations:` to a definition and they show up here."}
				</Empty>
			) : (
				<Table columns={["From", "Verb", "To", "Cardinality", "Definition"]}>
					{edges.map((edge) => {
						const from = graph.get(edge.from);
						const to = graph.get(edge.to);
						return (
							<tr
								key={edge.id}
								className={clsx(edge.id === selected && "bg-wash")}
							>
								<td className={td}>{from && <NodeLink node={from} />}</td>
								<td className={clsx(td, "whitespace-nowrap")}>
									<a
										href={selectHref(edge.id)}
										className="font-mono text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
									>
										{edge.label}
									</a>
								</td>
								<td className={td}>{to && <NodeLink node={to} />}</td>
								<td className={clsx(td, "whitespace-nowrap text-muted")}>
									{edge.cardinality}
								</td>
								<td className={clsx(td, "min-w-48 text-muted")}>
									{edge.definition}
								</td>
							</tr>
						);
					})}
				</Table>
			)}
		</Page>
	);
}
