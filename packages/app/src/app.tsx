import {
	BUILTIN_PAGES,
	type BuiltinPage,
	type Ontology,
	type Section,
	titleize,
} from "@ontox/core";
import { Empty } from "@ontox/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ChangesPage } from "./pages/changes.tsx";
import { CollectionPage } from "./pages/collection.tsx";
import { ExplorerPage } from "./pages/explorer.tsx";
import { GlossaryPage } from "./pages/glossary.tsx";
import { MapPage } from "./pages/map.tsx";
import { MarkdownPage } from "./pages/markdown.tsx";
import { OverviewPage } from "./pages/overview.tsx";
import { RelationshipsPage } from "./pages/relationships.tsx";
import { Panel } from "./panel.tsx";
import { Page } from "./parts.tsx";
import { useRoute } from "./router.ts";
import { SearchDialog } from "./search-dialog.tsx";
import { Sidebar, TopBar } from "./shell.tsx";
import { useWorkspace } from "./workspace.tsx";

const pages: Record<BuiltinPage, (props: { title: string }) => ReactNode> = {
	overview: OverviewPage,
	explorer: ExplorerPage,
	map: MapPage,
	relationships: RelationshipsPage,
	glossary: GlossaryPage,
};

/** Built-in pages stay reachable by link when the sidebar leaves them out. */
function findSection(ontology: Ontology, id: string): Section | undefined {
	const sections = ontology.sidebar.flatMap((g) => g.items);
	if (!id) return sections[0] ?? findSection(ontology, "overview");
	const section = sections.find((s) => s.id === id);
	if (section) return section;
	const page = BUILTIN_PAGES.find((p) => p === id);
	return (
		page && {
			type: "page",
			id: page,
			page,
			label: titleize(page),
			icon: "file",
		}
	);
}

export function App() {
	const { ontology } = useWorkspace();
	const { path } = useRoute();
	const [searching, setSearching] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	const scroller = useRef<HTMLElement>(null);

	const [sectionId = ""] = path.split("/");
	const section = findSection(ontology, sectionId);
	const changes = sectionId === "~changes";
	const label = changes ? "Changes" : section?.label;

	useEffect(() => {
		document.title = label ? `${label} · ${ontology.title}` : ontology.title;
	}, [label, ontology.title]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation
	useEffect(() => {
		scroller.current?.scrollTo(0, 0);
		setMenuOpen(false);
	}, [path]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey))
				return;
			event.preventDefault();
			setSearching((open) => !open);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	let content: ReactNode;
	if (changes) content = <ChangesPage />;
	else if (section?.type === "page") {
		const Content = pages[section.page];
		content = <Content title={section.label} />;
	} else if (section?.type === "collection")
		content = <CollectionPage key={section.id} section={section} />;
	else if (section?.type === "markdown")
		content = <MarkdownPage file={section.file} />;
	else
		content = (
			<Page>
				<Empty title="This page doesn't exist here">
					It may only exist in another version. Pick a section from the sidebar.
				</Empty>
			</Page>
		);

	return (
		<div className="flex h-dvh overflow-hidden">
			<Sidebar
				current={changes ? undefined : section?.id}
				open={menuOpen}
				onClose={() => setMenuOpen(false)}
			/>
			<div className="flex min-w-0 flex-1 flex-col">
				<TopBar
					label={label}
					onSearch={() => setSearching(true)}
					onMenu={() => setMenuOpen(true)}
				/>
				<div className="flex min-h-0 flex-1">
					<main ref={scroller} className="min-w-0 flex-1 overflow-y-auto">
						{content}
					</main>
					<Panel />
				</div>
			</div>
			<SearchDialog open={searching} onOpenChange={setSearching} />
		</div>
	);
}
