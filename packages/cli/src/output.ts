import { styleText } from "node:util";
import type { Diagnostic, Ontology } from "@ontox/core";

/** Something the user can fix. Printed without a stack trace. */
export class CliError extends Error {}

const paint = (format: Parameters<typeof styleText>[0]) => (text: string) =>
	styleText(format, text);

export const style = {
	bold: paint("bold"),
	dim: paint("dim"),
	red: paint("red"),
	green: paint("green"),
	yellow: paint("yellow"),
	cyan: paint("cyan"),
};

export const count = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

export function summarize(ontology: Ontology): string {
	return `${count(ontology.nodes.length, "definition")}, ${count(ontology.edges.length, "link")}`;
}

export function countProblems(diagnostics: Diagnostic[]) {
	const errors = diagnostics.filter((d) => d.severity === "error").length;
	return { errors, warnings: diagnostics.length - errors };
}

export function printDiagnostics(diagnostics: Diagnostic[]) {
	for (const [file, list] of Map.groupBy(diagnostics, (d) => d.file)) {
		console.log(`\n${style.bold(file)}`);
		for (const { severity, message, line } of list) {
			const mark = severity === "error" ? style.red("✗") : style.yellow("!");
			console.log(
				`  ${mark} ${style.dim(String(line ?? "-").padStart(3))}  ${message}`,
			);
		}
	}
	if (diagnostics.length > 0) console.log();
}

export function describeProblems(diagnostics: Diagnostic[]): string {
	const { errors, warnings } = countProblems(diagnostics);
	return [
		errors > 0 && style.red(count(errors, "error")),
		warnings > 0 && style.yellow(count(warnings, "warning")),
	]
		.filter(Boolean)
		.join(", ");
}
