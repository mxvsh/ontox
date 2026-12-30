import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { compile } from "./compile.ts";
import { titleize } from "./text.ts";
import type { Ontology, SourceFiles, VersionInfo } from "./types.ts";

const IGNORED_FOLDERS = new Set(["node_modules", "dist"]);
const VERSIONS_FOLDER = path.join(".ontox", "versions");

/** A published version keeps its sources, so newer compilers can still read it. */
interface Snapshot extends VersionInfo {
	title: string;
	sources: SourceFiles;
}

/** Every YAML and Markdown file below a folder. Hidden folders are left alone. */
export async function readSources(root: string): Promise<SourceFiles> {
	const files: SourceFiles = {};
	const walk = async (folder: string): Promise<void> => {
		const entries = await readdir(path.join(root, folder), {
			withFileTypes: true,
		});
		await Promise.all(
			entries.map(async (entry) => {
				if (entry.name.startsWith(".")) return;
				const file = folder ? `${folder}/${entry.name}` : entry.name;
				if (entry.isDirectory()) {
					if (!IGNORED_FOLDERS.has(entry.name)) await walk(file);
				} else if (entry.isFile() && /\.(ya?ml|md)$/i.test(entry.name))
					files[file] = await readFile(path.join(root, file), "utf8");
			}),
		);
	};
	await walk("");
	return files;
}

const folderTitle = (root: string) =>
	titleize(path.basename(path.resolve(root)));

export async function compileFolder(root: string): Promise<Ontology> {
	const [files, versions] = await Promise.all([
		readSources(root),
		listVersions(root),
	]);
	return compile(files, { title: folderTitle(root), versions });
}

export const isVersionId = (id: string) => /^[A-Za-z0-9][\w.-]*$/.test(id);

const versionFile = (root: string, id: string) =>
	path.join(root, VERSIONS_FOLDER, `${id}.json`);

/** Published versions, newest first. */
export async function listVersions(root: string): Promise<VersionInfo[]> {
	const names = await readdir(path.join(root, VERSIONS_FOLDER)).catch(
		(): string[] => [],
	);
	const versions = await Promise.all(
		names
			.filter((name) => name.endsWith(".json"))
			.map(async (name) => {
				const { id, publishedAt } = await readSnapshot(root, name.slice(0, -5));
				return { id, publishedAt };
			}),
	);
	return versions.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

async function readSnapshot(root: string, id: string): Promise<Snapshot> {
	return JSON.parse(await readFile(versionFile(root, id), "utf8"));
}

export async function compileVersion(
	root: string,
	id: string,
): Promise<Ontology> {
	const { title, sources, publishedAt } = await readSnapshot(root, id);
	return compile(sources, { title, version: { id, publishedAt } });
}

export async function saveVersion(
	root: string,
	id: string,
	ontology: Ontology,
	{ overwrite = false } = {},
): Promise<string> {
	const file = versionFile(root, id);
	const snapshot: Snapshot = {
		id,
		publishedAt: new Date().toISOString(),
		title: ontology.title,
		sources: ontology.sources,
	};
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, `${JSON.stringify(snapshot, null, 2)}\n`, {
		flag: overwrite ? "w" : "wx",
	});
	return file;
}
