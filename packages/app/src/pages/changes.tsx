import { diffLines, diffOntologies, titleize } from "@ontox/core";
import { Badge, Button, CopyButton, DiffCode, Empty } from "@ontox/ui";
import { Download, Trash2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { deleteDraft, editFile } from "../drafts.ts";
import { NodeLink, Page, PageHeader, Relation } from "../parts.tsx";
import { navigate } from "../router.ts";
import { useWorkspace } from "../workspace.tsx";

const tones = {
	added: "accent",
	changed: "caution",
	removed: "danger",
} as const;

/** What a draft changes, by meaning and by file. */
export function ChangesPage() {
	const { ontology, official, draft } = useWorkspace();
	const [confirming, setConfirming] = useState(false);
	const changes = useMemo(
		() => diffOntologies(official, ontology),
		[official, ontology],
	);
	if (!draft)
		return (
			<Page>
				<Empty title="You're not looking at a draft">
					Pick one from the menu at the top of the sidebar, or edit the source
					of any definition to start one.
				</Empty>
			</Page>
		);

	const files = Object.entries(draft.files);
	return (
		<Page>
			<PageHeader
				title={`Changes in ${draft.name}`}
				actions={
					confirming ? (
						<>
							<span className="text-sm text-muted">Delete this draft?</span>
							<Button
								onClick={() => {
									deleteDraft(draft.id);
									navigate("#/");
								}}
							>
								Delete
							</Button>
							<Button variant="ghost" onClick={() => setConfirming(false)}>
								Keep
							</Button>
						</>
					) : (
						<Button variant="ghost" onClick={() => setConfirming(true)}>
							<Trash2 size={14} aria-hidden />
							Delete draft
						</Button>
					)
				}
			>
				To make these official, copy the files back into your ontology folder.
			</PageHeader>

			{files.length === 0 ? (
				<Empty title="No changes yet">
					Open any definition, go to Source and choose Edit.
				</Empty>
			) : (
				<>
					<ul className="mb-10 divide-y rounded-lg border bg-surface">
						{changes.nodes.map(({ type, node, fields }) => (
							<li
								key={node.id}
								className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm"
							>
								<Badge tone={tones[type]}>{titleize(type)}</Badge>
								{type === "removed" ? node.name : <NodeLink node={node} />}
								<span className="text-muted">{fields.join(", ")}</span>
							</li>
						))}
						{changes.edges.map(({ type, edge }) => (
							<li
								key={edge.id}
								className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm"
							>
								<Badge tone={tones[type]}>{titleize(type)}</Badge>
								{type === "removed" ? (
									<code className="font-mono text-xs text-muted">
										{edge.id.replaceAll("~", " ")}
									</code>
								) : (
									<Relation edge={edge} />
								)}
							</li>
						))}
						{changes.nodes.length + changes.edges.length === 0 && (
							<li className="px-4 py-2.5 text-sm text-muted">
								Only comments or formatting changed.
							</li>
						)}
					</ul>
					<div className="space-y-8">
						{files.map(([file, { before, after }]) => (
							<section key={file}>
								<div className="mb-2 flex flex-wrap items-center gap-2">
									<h2 className="flex-1 font-mono text-xs font-medium break-all">
										{file}
									</h2>
									<CopyButton text={after} />
									<Button onClick={() => download(file, after)}>
										<Download size={14} aria-hidden />
										Download
									</Button>
									<Button
										variant="ghost"
										onClick={() => editFile(draft.id, file, before, before)}
									>
										<Undo2 size={14} aria-hidden />
										Undo
									</Button>
								</div>
								{official.sources[file] !== before && (
									<p className="mb-2 text-sm text-caution">
										The official file changed after you started this draft.
										Copying yours over it would undo that change.
									</p>
								)}
								<DiffCode lines={diffLines(before, after)} />
							</section>
						))}
					</div>
				</>
			)}
		</Page>
	);
}

function download(file: string, text: string) {
	const url = URL.createObjectURL(new Blob([text], { type: "text/yaml" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = file.split("/").pop() ?? file;
	link.click();
	URL.revokeObjectURL(url);
}
