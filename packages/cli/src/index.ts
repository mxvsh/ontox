#!/usr/bin/env node
import { parseArgs } from "node:util";
import { build } from "./commands/build.ts";
import { check } from "./commands/check.ts";
import { dev } from "./commands/dev.ts";
import { init } from "./commands/init.ts";
import { publish } from "./commands/publish.ts";
import { skill } from "./commands/skill.ts";
import { CliError, style } from "./output.ts";

declare const __VERSION__: string | undefined;

const HELP = `
${style.bold("ontox")}  Explore an ontology written in YAML

  ${style.bold("ontox init")} [folder]          Start from a small example
  ${style.bold("ontox dev")} [folder]           Open the site locally. Reloads as you edit
  ${style.bold("ontox check")} [folder]         Find broken links, duplicates and missing definitions
  ${style.bold("ontox build")} [folder]         Write a static site you can host anywhere
  ${style.bold("ontox publish")} <version> [folder]
                               Save a version for the site's version picker
  ${style.bold("ontox skill")}                  Print the YAML format, for you or a coding agent

The folder is the current one unless you name another.

Options
  --port <number>   dev: port to use (4400)
  --open            dev: open the browser
  --out <folder>    build: where to write the site (dist)
  --strict          check: fail on warnings too
  --force           build, publish: replace what is already there
  -h, --help        Show this
  -v, --version     Show the version of ontox
`;

async function main() {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			port: { type: "string" },
			open: { type: "boolean" },
			out: { type: "string" },
			strict: { type: "boolean" },
			force: { type: "boolean" },
			help: { type: "boolean", short: "h" },
			version: { type: "boolean", short: "v" },
		},
	});
	if (values.version) {
		console.log(typeof __VERSION__ === "string" ? __VERSION__ : "dev");
		return;
	}
	const [command, ...args] = positionals;
	if (values.help || !command) {
		console.log(HELP);
		return;
	}
	switch (command) {
		case "init":
			return init(args[0]);
		case "dev":
			return dev(args[0] ?? ".", values);
		case "check":
			return check(args[0] ?? ".", values);
		case "build":
			return build(args[0] ?? ".", values);
		case "publish":
			return publish(args[0], args[1] ?? ".", values);
		case "skill":
			return skill();
		default:
			throw new CliError(
				`There is no "${command}" command. Run "ontox --help" to see them all.`,
			);
	}
}

main().catch((error: unknown) => {
	const known =
		error instanceof CliError ||
		// Unknown or incomplete options.
		(error instanceof TypeError &&
			String((error as { code?: string }).code).startsWith("ERR_PARSE_ARGS"));
	console.error(
		known ? `${style.red("✗")} ${(error as Error).message}` : error,
	);
	process.exitCode = 1;
});
