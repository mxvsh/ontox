import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { NodeLink, Page } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

/** A page someone wrote. Links such as `[booking](Booking)` open definitions. */
export function MarkdownPage({ file }: { file: string }) {
	const { ontology, graph } = useWorkspace();
	return (
		<Page>
			<article className="prose">
				<Markdown
					remarkPlugins={[remarkGfm]}
					components={{
						a: ({ href = "", children }) => {
							if (/^(https?:|mailto:)/.test(href))
								return (
									<a href={href} target="_blank" rel="noreferrer">
										{children}
									</a>
								);
							const node = graph.find(decodeURI(href));
							return node ? (
								<NodeLink node={node}>{children}</NodeLink>
							) : (
								children
							);
						},
					}}
				>
					{ontology.sources[file] ?? ""}
				</Markdown>
			</article>
		</Page>
	);
}
