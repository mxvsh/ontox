import path from "node:path";
import { isVersionId, listVersions, saveVersion } from "@ontox/core/node";
import {
	CliError,
	countProblems,
	printDiagnostics,
	style,
	summarize,
} from "../output.ts";
import { loadOntology, openFolder } from "../project.ts";

export async function publish(
	id: string | undefined,
	folder: string,
	options: { force?: boolean },
) {
	if (!id)
		throw new CliError(`Name the version, for example "ontox publish v1.0".`);
	if (!isVersionId(id))
		throw new CliError(
			`"${id}" can't be a version name. Use letters, numbers, dots and dashes.`,
		);
	const root = await openFolder(folder);
	const ontology = await loadOntology(root);
	if (countProblems(ontology.diagnostics).errors > 0) {
		printDiagnostics(ontology.diagnostics);
		throw new CliError("Fix the errors before publishing a version.");
	}
	const exists = (await listVersions(root)).some((v) => v.id === id);
	if (exists && !options.force)
		throw new CliError(
			`${id} is already published. Pick another name, or replace it with --force.`,
		);
	const file = await saveVersion(root, id, ontology, { overwrite: exists });
	console.log(
		`${style.green("✓")} Published ${id} with ${summarize(ontology)}
  ${style.dim(path.relative(process.cwd(), file))}

Commit that file, then run "ontox build" to include it in the site.`,
	);
}
