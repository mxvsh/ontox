import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Ontology } from "@ontox/core";
import { compileFolder } from "@ontox/core/node";
import { CliError } from "./output.ts";

/** Files that ship next to the compiled CLI. */
const asset = (name: string) =>
	fileURLToPath(new URL(`./${name}`, import.meta.url));
export const appFolder = asset("app");
export const templateFolder = asset("template");
export const skillFile = asset("SKILL.md");

export async function openFolder(folder: string): Promise<string> {
	const root = path.resolve(folder);
	const info = await stat(root).catch(() => undefined);
	if (!info?.isDirectory()) throw new CliError(`"${folder}" isn't a folder.`);
	return root;
}

/** Compiles a folder, and explains what to do when there is nothing in it. */
export async function loadOntology(root: string): Promise<Ontology> {
	const ontology = await compileFolder(root);
	const broken = ontology.diagnostics.some((d) => d.code === "invalid-yaml");
	if (ontology.nodes.length === 0 && !broken)
		throw new CliError(
			`No definitions found in ${root}.\n  Run "ontox init my-ontology" to start from an example.`,
		);
	return ontology;
}
