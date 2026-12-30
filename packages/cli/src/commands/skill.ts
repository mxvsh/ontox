import { readFile } from "node:fs/promises";
import { skillFile } from "../project.ts";

/** The guide for coding agents, always the one for this version of ontox. */
export async function skill() {
	const text = await readFile(skillFile, "utf8");
	// The header is for tools that install skills.
	console.log(text.replace(/^---\n.*?\n---\n+/s, "").trimEnd());
}
