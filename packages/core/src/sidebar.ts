import { matchesFilter } from "./collection.ts";
import { type Config, type Report, readIcon } from "./config.ts";
import { BUILTIN_KINDS, type KindRegistry } from "./kinds.ts";
import { closest, isRecord, slug, titleize, toText } from "./text.ts";
import {
	BUILTIN_PAGES,
	type BuiltinPage,
	type CollectionSection,
	type Edge,
	type OntologyNode,
	type PageSection,
	type Section,
	type SidebarGroup,
	type SourceFiles,
	VIEWS,
	type View,
} from "./types.ts";

const PAGES: Record<BuiltinPage, { label: string; icon: string }> = {
	overview: { label: "Overview", icon: "home" },
	explorer: { label: "Architecture Explorer", icon: "compass" },
	map: { label: "Map", icon: "map" },
	relationships: { label: "Relationships", icon: "link" },
	glossary: { label: "Glossary", icon: "book" },
};

const page = (id: BuiltinPage): PageSection => ({
	type: "page",
	id,
	page: id,
	...PAGES[id],
});

export interface SidebarInput {
	nodes: OntologyNode[];
	edges: Edge[];
	kinds: KindRegistry;
	files: SourceFiles;
	config: Config;
	report: Report;
}

export function buildSidebar(input: SidebarInput): {
	groups: SidebarGroup[];
	/** Markdown files the sidebar links to. */
	pages: string[];
} {
	const groups = input.config.sidebar
		? configured(input, input.config.sidebar)
		: automatic(input);
	const pages = groups
		.flatMap((g) => g.items)
		.flatMap((s) => (s.type === "markdown" ? [s.file] : []));
	return { groups, pages };
}

function kindSection(kinds: KindRegistry, id: string): CollectionSection {
	const info = kinds.info[id];
	const builtin = BUILTIN_KINDS.find((k) => k.id === id);
	// A renamed kind keeps the name its author gave it.
	const renamed = builtin && info && info.plural !== builtin.plural;
	return {
		type: "collection",
		id,
		label: (renamed ? undefined : builtin?.section) ?? info?.plural ?? id,
		icon: info?.icon ?? "tag",
		filter: { kind: id },
		view: id === "process" ? "steps" : "list",
		...(id === "entity" && { groupBy: "domain" }),
	};
}

/** Without a `sidebar:` in the config, sections follow from what exists. */
function automatic({ nodes, edges, kinds }: SidebarInput): SidebarGroup[] {
	const present = new Set(nodes.map((n) => n.kind));
	const pick = (...ids: string[]) =>
		ids.filter((id) => present.has(id)).map((id) => kindSection(kinds, id));
	const builtin = new Set(BUILTIN_KINDS.map((k) => k.id));
	const custom = [...present].filter((id) => !builtin.has(id)).sort();

	return [
		{ items: [page("overview"), page("explorer"), page("map")] },
		{
			label: "Model",
			items: [
				...pick("participant", "entity"),
				...(edges.length > 0 ? [page("relationships")] : []),
			],
		},
		{ label: "Activity", items: pick("role", "process", "surface") },
		{ label: "Assurance", items: pick("policy", "scenario", "decision") },
		{ label: "Reference", items: [...pick(...custom), page("glossary")] },
	].filter((group) => group.items.length > 0);
}

function configured(input: SidebarInput, entries: unknown[]): SidebarGroup[] {
	const { nodes, kinds, files, config, report } = input;
	const warn = (message: string) =>
		report("warning", "invalid-sidebar", message, config.file);
	const ids = new Set<string>();
	const unique = (id: string) => {
		const base = id || "section";
		let candidate = base;
		for (let n = 2; ids.has(candidate); n++) candidate = `${base}-${n}`;
		ids.add(candidate);
		return candidate;
	};
	const isPage = (name: string): name is BuiltinPage =>
		(BUILTIN_PAGES as readonly string[]).includes(name);
	const present = new Set(nodes.map((n) => n.kind));

	const named = (name: string): Section | undefined => {
		if (isPage(name)) return page(name);
		const id = kinds.fromName(name);
		if (id && (present.has(id) || id in kinds.info))
			return kindSection(kinds, id);
		if (id) return undefined; // A known kind with nothing in it yet: hide it.
		const suggestion = closest(name, [...BUILTIN_PAGES, ...present]);
		warn(
			`sidebar: nothing is called "${name}"${suggestion ? `, did you mean "${suggestion}"?` : ""}`,
		);
	};

	const read = (entry: unknown): Section | undefined => {
		if (typeof entry === "string") {
			const section = named(entry);
			return section && { ...section, id: unique(section.id) };
		}
		if (!isRecord(entry)) {
			warn("sidebar: each item must be a name or a set of options");
			return;
		}
		let section: Section | undefined;
		const pageName = toText(entry.page);
		const kindName = toText(entry.kind);
		const label = toText(entry.label);
		if (pageName && isPage(pageName)) section = page(pageName);
		else if (pageName) {
			const file = pageName.replace(/^\.\//, "");
			if (!/\.md$/i.test(file) || !(file in files)) {
				warn(
					`sidebar: page "${pageName}" isn't a Markdown file in this folder`,
				);
				return;
			}
			const name = file.replace(/^.*\/|\.md$/gi, "");
			section = {
				type: "markdown",
				id: slug(label ?? name),
				label: titleize(name),
				icon: "file",
				file,
			};
		} else if (kindName) section = named(kindName);
		else if (isRecord(entry.filter)) {
			section = {
				type: "collection",
				id: slug(label ?? "filtered"),
				label: "Filtered",
				icon: "eye",
				filter: {},
				view: "list",
			};
		} else {
			warn(
				"sidebar: an item needs one of `kind`, `filter`, `page` or `section`",
			);
			return;
		}
		if (!section) return;

		if (label) section.label = label;
		section.icon = readIcon(entry.icon, warn) ?? section.icon;
		if (section.type === "collection") {
			if (isRecord(entry.filter)) {
				const { kind, ...rest } = entry.filter;
				const kindId = toText(kind);
				section.filter = {
					...section.filter,
					...(kindId && { kind: kinds.fromName(kindId) ?? kindId }),
					...rest,
				};
			}
			const view = toText(entry.view);
			if (view && !(VIEWS as readonly string[]).includes(view))
				warn(`sidebar: view "${view}" must be one of ${VIEWS.join(", ")}`);
			else if (view) section.view = view as View;
			if ("groupBy" in entry) section.groupBy = toText(entry.groupBy);
		}
		return { ...section, id: unique(section.id) };
	};

	const groups: SidebarGroup[] = [];
	let loose: SidebarGroup | undefined;
	for (const entry of entries) {
		if (isRecord(entry) && Array.isArray(entry.items)) {
			loose = undefined;
			const items = entry.items.map(read).filter((s) => s !== undefined);
			if (items.length > 0)
				groups.push({ label: toText(entry.section), items });
			continue;
		}
		const section = read(entry);
		if (!section) continue;
		if (!loose) {
			loose = { items: [] };
			groups.push(loose);
		}
		loose.items.push(section);
	}

	const sections = groups.flatMap((g) => g.items);
	const hasGlossary = sections.some((s) => s.id === "glossary");
	for (const kind of present) {
		const covered =
			(kind === "term" && hasGlossary) ||
			nodes.some(
				(n) =>
					n.kind === kind &&
					sections.some(
						(s) => s.type === "collection" && matchesFilter(n, s.filter),
					),
			);
		if (!covered)
			report(
				"warning",
				"not-in-sidebar",
				`${kinds.info[kind]?.plural ?? kind} exist but no sidebar item shows them`,
				config.file,
			);
	}
	return groups;
}
