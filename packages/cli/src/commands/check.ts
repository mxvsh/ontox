import {
	count,
	countProblems,
	describeProblems,
	printDiagnostics,
	style,
	summarize,
} from "../output.ts";
import { loadOntology, openFolder } from "../project.ts";

export async function check(folder: string, options: { strict?: boolean }) {
	const ontology = await loadOntology(await openFolder(folder));
	const { diagnostics, skipped } = ontology;
	printDiagnostics(diagnostics);
	if (skipped.length > 0)
		console.log(
			style.dim(
				`Skipped ${count(skipped.length, "file")} without definitions: ${skipped.join(", ")}`,
			),
		);

	const { errors, warnings } = countProblems(diagnostics);
	if (errors + warnings === 0)
		console.log(`${style.green("✓")} ${summarize(ontology)}, no problems`);
	else console.log(`${summarize(ontology)}: ${describeProblems(diagnostics)}`);
	if (errors > 0 || (options.strict && warnings > 0)) process.exitCode = 1;
}
