import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Ontology } from "@ontox/core";
import { compileVersion } from "@ontox/core/node";
import {
	CliError,
	countProblems,
	describeProblems,
	printDiagnostics,
	style,
	summarize,
} from "../output.ts";
import { appFolder, loadOntology, openFolder } from "../project.ts";

/** Marks a folder as ours, so that a rebuild may clear it. */
const MARKER = "ontology.json";

export async function build(
	folder: string,
	options: { out?: string; force?: boolean },
) {
	const root = await openFolder(folder);
	const ontology = await loadOntology(root);
	const { errors } = countProblems(ontology.diagnostics);
	if (errors > 0) {
		printDiagnostics(ontology.diagnostics);
		throw new CliError("Fix the errors before building the site.");
	}

	const outName = options.out ?? "dist";
	const out = path.resolve(outName);
	await prepare(out, outName, root, options.force);

	await cp(appFolder, out, { recursive: true });
	const page = await readFile(path.join(appFolder, "index.html"), "utf8");
	await writeFile(path.join(out, "index.html"), withMetadata(page, ontology));
	await writeJson(path.join(out, MARKER), ontology);
	await mkdir(path.join(out, "versions"), { recursive: true });
	for (const { id } of ontology.versions)
		await writeJson(
			path.join(out, "versions", `${id}.json`),
			await compileVersion(root, id),
		);

	const problems = describeProblems(ontology.diagnostics);
	console.log(`${style.green("✓")} Built ${summarize(ontology)} into ${style.bold(outName)}${problems && ` (${problems}, see "ontox check")`}

Upload that folder to any static host. It also works from a subfolder.
To look at it first: ${style.cyan(`npx serve ${outName}`)}`);
}

/** Never clears a folder that something else may have written. */
async function prepare(out: string, name: string, root: string, force = false) {
	for (const [folder, what] of [
		[root, "your ontology"],
		[process.cwd(), "the folder you're in"],
	] as const) {
		const inside = path.relative(out, folder);
		if (!inside.startsWith("..") && !path.isAbsolute(inside))
			throw new CliError(
				`"${name}" contains ${what}. Choose another folder with --out.`,
			);
	}
	const entries = await readdir(out).catch((): string[] => []);
	if (entries.length === 0) return;
	if (!entries.includes(MARKER) && !force)
		throw new CliError(
			`"${name}" has files that ontox didn't write. Choose another folder with --out, or replace it with --force.`,
		);
	await rm(out, { recursive: true });
}

/** A built site is for readers. Notes for the author stay behind. */
const writeJson = (file: string, ontology: Ontology) =>
	writeFile(
		file,
		JSON.stringify({ ...ontology, diagnostics: [], skipped: [] }, null, 2),
	);

const escapeHtml = (text: string) =>
	text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Search engines and link previews don't run scripts. */
export function withMetadata(page: string, ontology: Ontology): string {
	const title = escapeHtml(ontology.title);
	const description = escapeHtml(
		ontology.description ?? `Explore ${ontology.title}.`,
	);
	return page.replace(
		/<title>.*<\/title>/,
		() => `<title>${title}</title>
		<meta name="description" content="${description}" />
		<meta property="og:title" content="${title}" />
		<meta property="og:description" content="${description}" />`,
	);
}
