import {
	type CollectionSection,
	groupNodes,
	matchesFilter,
	type Section,
} from "@ontox/core";
import {
	Button,
	buttonClass,
	Icon,
	Menu,
	MenuGroup,
	MenuItem,
} from "@ontox/ui";
import clsx from "clsx";
import {
	Braces,
	ChevronsUpDown,
	Menu as MenuIcon,
	Moon,
	Plus,
	Search,
	Sun,
} from "lucide-react";
import { useState } from "react";
import { createDraft, useDrafts } from "./drafts.ts";
import { navigate, pageHref, paramsHref, useRoute } from "./router.ts";
import { draftVersion, useWorkspace } from "./workspace.tsx";

const formatDate = (iso: string) =>
	new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

export function Sidebar({
	current,
	open,
	onClose,
}: {
	current: string | undefined;
	/** Only matters on small screens, where the sidebar is a drawer. */
	open: boolean;
	onClose: () => void;
}) {
	const { ontology } = useWorkspace();
	return (
		<>
			{open && (
				<button
					type="button"
					aria-label="Close menu"
					onClick={onClose}
					className="fixed inset-0 z-30 bg-[oklch(0.2_0.02_200/0.35)] md:hidden"
				/>
			)}
			<nav
				aria-label="Sections"
				className={clsx(
					"flex w-62 shrink-0 flex-col border-r bg-canvas max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-float",
					!open && "max-md:hidden",
				)}
			>
				<div className="p-2.5">
					<VersionPicker />
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-6">
					{ontology.sidebar.map((group, i) => (
						<div
							key={group.label ?? `group-${i}`}
							className={clsx(i > 0 && "mt-5")}
						>
							{group.label && (
								<h2 className="mb-1 px-2 text-xs font-medium text-faint">
									{group.label}
								</h2>
							)}
							<ul>
								{group.items.map((section) => (
									<SidebarItem
										key={section.id}
										section={section}
										active={section.id === current}
									/>
								))}
							</ul>
						</div>
					))}
				</div>
			</nav>
		</>
	);
}

function SidebarItem({
	section,
	active,
}: {
	section: Section;
	active: boolean;
}) {
	return (
		<li>
			<a
				href={pageHref(section.id)}
				aria-current={active ? "page" : undefined}
				className="flex min-h-8 items-center gap-2.5 rounded-md px-2 py-1 text-sm text-muted transition-colors hover:bg-sunken hover:text-ink aria-[current]:bg-wash aria-[current]:font-medium aria-[current]:text-accent"
			>
				<Icon name={section.icon} size={15} />
				{section.label}
			</a>
			{active && section.type === "collection" && section.groupBy && (
				<SubItems section={section} groupBy={section.groupBy} />
			)}
		</li>
	);
}

function SubItems({
	section,
	groupBy,
}: {
	section: CollectionSection;
	groupBy: string;
}) {
	const { ontology } = useWorkspace();
	const selected = useRoute().params.get("group");
	const nodes = ontology.nodes.filter((n) => matchesFilter(n, section.filter));
	const groups = groupNodes(ontology, nodes, groupBy).filter((g) => g.key);
	if (groups.length < 2) return null;
	return (
		<ul className="my-1 ml-[15px] border-l pl-2.5">
			{groups.map((group) => (
				<li key={group.key}>
					<a
						href={pageHref(section.id, { group: group.key })}
						aria-current={group.key === selected ? "true" : undefined}
						className="flex h-7 items-center justify-between gap-2 rounded-md px-2 text-sm text-muted hover:bg-sunken hover:text-ink aria-[current]:font-medium aria-[current]:text-accent"
					>
						<span className="truncate">{group.label}</span>
						<span className="text-xs text-faint tabular-nums">
							{group.nodes.length}
						</span>
					</a>
				</li>
			))}
		</ul>
	);
}

function VersionPicker() {
	const { ontology, official, draft } = useWorkspace();
	const drafts = useDrafts();
	const current = draft?.name ?? ontology.version?.id ?? "Official";
	const go = (v: string | undefined) => navigate(paramsHref({ v }));
	return (
		<Menu
			trigger={
				<button
					type="button"
					className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-sunken"
				>
					<span className="min-w-0 flex-1">
						<span className="block truncate text-sm font-semibold">
							{ontology.title}
						</span>
						<span
							className={clsx(
								"block truncate text-xs",
								draft ? "text-caution" : "text-muted",
							)}
						>
							{current}
						</span>
					</span>
					<ChevronsUpDown size={14} className="text-faint" aria-hidden />
				</button>
			}
		>
			<MenuItem
				selected={!draft && !ontology.version}
				onSelect={() => go(undefined)}
			>
				Official
			</MenuItem>
			{official.versions.length > 0 && (
				<MenuGroup label="Published">
					{official.versions.map((version) => (
						<MenuItem
							key={version.id}
							hint={formatDate(version.publishedAt)}
							selected={ontology.version?.id === version.id}
							onSelect={() => go(version.id)}
						>
							{version.id}
						</MenuItem>
					))}
				</MenuGroup>
			)}
			<MenuGroup label="Your drafts, only in this browser">
				{drafts.map((d) => (
					<MenuItem
						key={d.id}
						selected={d.id === draft?.id}
						onSelect={() => go(draftVersion(d.id))}
					>
						{d.name}
					</MenuItem>
				))}
				<MenuItem onSelect={() => go(draftVersion(createDraft().id))}>
					<span className="flex items-center gap-1.5">
						<Plus size={14} aria-hidden /> New draft
					</span>
				</MenuItem>
			</MenuGroup>
		</Menu>
	);
}

export function TopBar({
	label,
	onSearch,
	onMenu,
}: {
	label: string | undefined;
	onSearch: () => void;
	onMenu: () => void;
}) {
	const { ontology, graph, json, draft } = useWorkspace();
	const { path, params } = useRoute();
	const [section, ...rest] = path.split("/");
	const subject = graph.get(rest.join("/"));
	const group = params.get("group");
	const groupName = ontology.domains.find((d) => d.id === group)?.name ?? group;
	const last = subject?.name ?? groupName;
	const edits = Object.keys(draft?.files ?? {}).length;

	return (
		<header className="flex h-13 shrink-0 items-center gap-2 border-b px-3 md:px-5">
			<Button
				variant="ghost"
				icon
				aria-label="Open menu"
				onClick={onMenu}
				className="md:hidden"
			>
				<MenuIcon size={16} aria-hidden />
			</Button>
			<nav
				aria-label="Breadcrumbs"
				className="flex min-w-0 flex-1 items-center gap-2 text-sm"
			>
				<a
					href={pageHref("")}
					className="truncate text-muted hover:text-ink max-md:hidden"
				>
					{ontology.title}
				</a>
				<span className="text-edge max-md:hidden">/</span>
				{last ? (
					<>
						<a
							href={pageHref(section ?? "")}
							className="truncate text-muted hover:text-ink"
						>
							{label}
						</a>
						<span className="text-edge">/</span>
						<span className="truncate font-medium">{last}</span>
					</>
				) : (
					<span className="truncate font-medium">{label}</span>
				)}
			</nav>

			{draft && (
				<a href={pageHref("~changes")} className={buttonClass()}>
					<span className="max-md:hidden">Review changes</span>
					<span className="md:hidden">Changes</span>
					<span className="text-caution tabular-nums">{edits}</span>
				</a>
			)}
			<button
				type="button"
				onClick={onSearch}
				className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-edge bg-surface px-2.5 text-sm text-faint hover:text-ink md:w-56"
			>
				<Search size={14} aria-hidden />
				<span className="flex-1 text-left max-md:sr-only">Search</span>
				<kbd className="font-sans text-xs max-md:hidden">
					{/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}
				</kbd>
			</button>
			{json && (
				<a
					href={json}
					target="_blank"
					rel="noreferrer"
					aria-label="Compiled JSON"
					title="Compiled JSON"
					className={buttonClass({ variant: "ghost", icon: true })}
				>
					<Braces size={16} aria-hidden />
				</a>
			)}
			<ThemeToggle />
		</header>
	);
}

function ThemeToggle() {
	const [theme, setTheme] = useState(document.documentElement.dataset.theme);
	const next = theme === "dark" ? "light" : "dark";
	const label = `Switch to ${next} theme`;
	return (
		<Button
			variant="ghost"
			icon
			aria-label={label}
			title={label}
			onClick={() => {
				document.documentElement.dataset.theme = next;
				localStorage.setItem("ontox:theme", next);
				setTheme(next);
			}}
		>
			{theme === "dark" ? (
				<Sun size={16} aria-hidden />
			) : (
				<Moon size={16} aria-hidden />
			)}
		</Button>
	);
}
