/** Path relative to the ontology folder (always with forward slashes) → file text. */
export type SourceFiles = Record<string, string>;

export interface SourceRef {
	file: string;
	/** 1-based, inclusive. */
	line: number;
	endLine: number;
}

export interface Diagnostic {
	severity: "error" | "warning";
	code: string;
	message: string;
	file: string;
	line?: number;
}

export interface KindInfo {
	id: string;
	/** "Entity" */
	label: string;
	/** "Entities" */
	plural: string;
	icon: string;
	/** Hue angle (0–360). The theme decides lightness and chroma. */
	hue: number;
}

export interface Attribute {
	name: string;
	type?: string;
	required: boolean;
	sensitive: boolean;
	notes?: string;
	extra: Record<string, unknown>;
}

export interface Step {
	name: string;
	description?: string;
	/** Everything else written on the step, such as `actor` or `uses`. */
	fields: Record<string, unknown>;
}

export interface OntologyNode {
	/** `kind/slug`, for example `entity/booking`. */
	id: string;
	kind: string;
	name: string;
	definition?: string;
	status?: string;
	/** Domain id. */
	domain?: string;
	aliases: string[];
	tags: string[];
	/** Ids of supertypes that exist. */
	extends: string[];
	attributes: Attribute[];
	steps: Step[];
	rules: string[];
	questions: string[];
	examples: unknown[];
	/** Fields ontox has no special meaning for. They are still shown. */
	fields: Record<string, unknown>;
	source: SourceRef;
}

export interface Edge {
	id: string;
	/** The verb as written, for example `madeBy`. */
	type: string;
	/** The verb as read, for example `made by`. */
	label: string;
	from: string;
	to: string;
	/** `relation`: declared. `field`: found in a field or step. `extends`: supertype. */
	origin: "relation" | "field" | "extends";
	definition?: string;
	cardinality?: string;
	owner?: string;
	rules: string[];
	examples: unknown[];
	fields: Record<string, unknown>;
	source: SourceRef;
}

export interface Domain {
	id: string;
	name: string;
	definition?: string;
}

export const VIEWS = ["list", "table", "cards", "diagram", "steps"] as const;
export type View = (typeof VIEWS)[number];

export const BUILTIN_PAGES = [
	"overview",
	"explorer",
	"map",
	"relationships",
	"glossary",
] as const;
export type BuiltinPage = (typeof BUILTIN_PAGES)[number];

interface SectionBase {
	id: string;
	label: string;
	icon: string;
}

export interface PageSection extends SectionBase {
	type: "page";
	page: BuiltinPage;
}

export interface CollectionSection extends SectionBase {
	type: "collection";
	filter: Record<string, unknown>;
	view: View;
	groupBy?: string;
}

export interface MarkdownSection extends SectionBase {
	type: "markdown";
	/** Key in `Ontology.sources`. */
	file: string;
}

export type Section = PageSection | CollectionSection | MarkdownSection;

export interface SidebarGroup {
	label?: string;
	items: Section[];
}

export interface VersionInfo {
	id: string;
	publishedAt: string;
}

export interface Ontology {
	schema: 1;
	title: string;
	description?: string;
	accent?: string;
	/** Set on a published version. Absent on the current one. */
	version?: VersionInfo;
	versions: VersionInfo[];
	kinds: Record<string, KindInfo>;
	domains: Domain[];
	nodes: OntologyNode[];
	edges: Edge[];
	sidebar: SidebarGroup[];
	diagnostics: Diagnostic[];
	/** YAML files that hold no definitions. Their text is never included. */
	skipped: string[];
	/** Text of every file that was used, so the site can show and draft edits. */
	sources: SourceFiles;
}
