import { cp, readdir } from "node:fs/promises";
import path from "node:path";
import { CliError, style } from "../output.ts";
import { templateFolder } from "../project.ts";

export async function init(folder = "my-ontology") {
	const target = path.resolve(folder);
	const existing = await readdir(target).catch(() => []);
	if (existing.some((name) => !name.startsWith(".")))
		throw new CliError(`"${folder}" already has files in it.`);
	await cp(templateFolder, target, { recursive: true });
	console.log(`${style.green("✓")} Created ${folder}

  ${style.cyan(`npx @ontox/cli dev ${folder}`)}

The example is a small booking business. Change it, or replace it with your own.`);
}
