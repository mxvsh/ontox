import { compile, Graph, type Ontology } from "@ontox/core";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { applyDraft, type Draft, useDrafts } from "./drafts.ts";
import { useRoute } from "./router.ts";

/** `ontox dev` marks what it serves, so the page knows to listen for changes. */
type Served = Ontology & { live?: boolean };

export interface Workspace {
	/** What the site shows: the official version, a published one or a draft. */
	ontology: Ontology;
	graph: Graph;
	official: Ontology;
	draft?: Draft;
	/** Where the compiled JSON lives. Drafts have none. */
	json?: string;
}

const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
	const workspace = useContext(WorkspaceContext);
	if (!workspace) throw new Error("Workspace is missing");
	return workspace;
}

type Loaded = { url: string; data?: Served; error?: string };

async function load(url: string): Promise<Loaded> {
	try {
		const response = await fetch(url, { cache: "no-cache" });
		if (!response.ok) throw new Error(`${response.status} for ${url}`);
		return { url, data: await response.json() };
	} catch (error) {
		return { url, error: error instanceof Error ? error.message : "Unknown" };
	}
}

function useJson(url: string | undefined): Loaded | undefined {
	const [loaded, setLoaded] = useState<Loaded>();
	const live = loaded?.data?.live;
	useEffect(() => {
		if (!url) return;
		let current = true;
		const refresh = () =>
			load(url).then((next) => {
				if (current) setLoaded(next);
			});
		refresh();
		if (!live) {
			return () => {
				current = false;
			};
		}
		const events = new EventSource("./ontox-events");
		events.onmessage = refresh;
		return () => {
			current = false;
			events.close();
		};
	}, [url, live]);
	return loaded?.url === url ? loaded : undefined;
}

const DRAFT = "draft:";
/** How a draft appears in the `v` parameter. */
export const draftVersion = (id: string) => `${DRAFT}${id}`;

export function WorkspaceProvider({ children }: { children: ReactNode }) {
	const version = useRoute().params.get("v");
	const drafts = useDrafts();
	const official = useJson("./ontology.json");

	const isDraft = version?.startsWith(DRAFT);
	const publishedUrl =
		version && !isDraft
			? `./versions/${encodeURIComponent(version)}.json`
			: undefined;
	const published = useJson(publishedUrl);
	const draft = isDraft
		? drafts.find((d) => draftVersion(d.id) === version)
		: undefined;

	const workspace = useMemo((): Workspace | undefined => {
		if (!official?.data) return;
		const base = official.data;
		const make = (ontology: Ontology, rest: Partial<Workspace>): Workspace => ({
			ontology,
			graph: new Graph(ontology),
			official: base,
			...rest,
		});
		if (draft) {
			const { title, versions } = base;
			const sources = applyDraft(base.sources, draft);
			return make(compile(sources, { title, versions }), { draft });
		}
		if (publishedUrl)
			return published?.data && make(published.data, { json: publishedUrl });
		return make(base, { json: "./ontology.json" });
	}, [official, published, publishedUrl, draft]);

	const accent = workspace?.ontology.accent;
	useEffect(() => {
		const { style } = document.documentElement;
		if (accent) style.setProperty("--accent-base", accent);
		else style.removeProperty("--accent-base");
	}, [accent]);

	const error = official?.error ?? published?.error;
	if (error)
		return (
			<Notice title="This ontology couldn't be loaded">
				{publishedUrl ? (
					<>
						Version {version} isn't available.{" "}
						<a href="#/" className="text-accent underline">
							Open the official version
						</a>
					</>
				) : window.location.protocol === "file:" ? (
					"Browsers don't let pages opened as files load data. Serve this folder instead, for example with `npx serve`."
				) : (
					error
				)}
			</Notice>
		);
	if (!workspace) return null;
	return <WorkspaceContext value={workspace}>{children}</WorkspaceContext>;
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
	return (
		<main className="grid min-h-dvh place-items-center p-6">
			<div className="max-w-md">
				<h1 className="text-lg font-semibold">{title}</h1>
				<p className="mt-1 text-muted">{children}</p>
			</div>
		</main>
	);
}
