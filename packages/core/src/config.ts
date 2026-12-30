import { LineCounter, parseDocument } from "yaml";
import { ICONS, isIcon } from "./icons.ts";
import type { KindRegistry } from "./kinds.ts";
import { closest, isRecord, toText } from "./text.ts";
import type { Diagnostic, SourceFiles } from "./types.ts";

export const CONFIG_FILES = ["ontox.config.yml", "ontox.config.yaml"];

export interface Config {
	file: string;
	title?: string;
	description?: string;
	accent?: string;
	sidebar?: unknown[];
}

export type Report = (
	severity: Diagnostic["severity"],
	code: string,
	message: string,
	file: string,
	line?: number,
) => void;

/** Reads the optional config file and teaches its `kinds:` to the registry. */
export function readConfig(
	files: SourceFiles,
	kinds: KindRegistry,
	report: Report,
): Config {
	const file = CONFIG_FILES.find((name) => name in files);
	if (!file) return { file: CONFIG_FILES[0] as string };
	const config: Config = { file };
	const warn = (message: string) =>
		report("warning", "invalid-config", message, file);

	const lines = new LineCounter();
	const doc = parseDocument(files[file] ?? "", { lineCounter: lines });
	const [error] = doc.errors;
	if (error) {
		report(
			"error",
			"invalid-yaml",
			error.message.split("\n")[0]?.replace(/ at line.*$/, "") ?? "",
			file,
			error.linePos?.[0].line,
		);
		return config;
	}
	const value: unknown = doc.toJS();
	if (!isRecord(value)) return config;

	config.title = toText(value.title);
	config.description = toText(value.description);

	const theme = isRecord(value.theme) ? value.theme : {};
	const accent = toText(theme.accent);
	if (accent) {
		if (/^#[0-9a-f]{6}$/i.test(accent)) config.accent = accent;
		else warn(`theme.accent must look like "#0e7c66", got "${accent}"`);
	}

	if (isRecord(value.kinds)) {
		for (const [name, raw] of Object.entries(value.kinds)) {
			const options = isRecord(raw) ? raw : {};
			const label = toText(options.label);
			const plural = toText(options.plural);
			const icon = readIcon(options.icon, warn);
			const hue =
				typeof options.hue === "number"
					? ((options.hue % 360) + 360) % 360
					: undefined;
			kinds.declare(name, {
				...(label && { label }),
				...(plural && { plural }),
				...(icon && { icon }),
				...(hue !== undefined && { hue }),
			});
		}
	}

	if (Array.isArray(value.sidebar)) config.sidebar = value.sidebar;
	else if (value.sidebar !== undefined && value.sidebar !== null)
		warn("sidebar must be a list");

	return config;
}

export function readIcon(
	value: unknown,
	warn: (message: string) => void,
): string | undefined {
	const icon = toText(value);
	if (!icon) return undefined;
	if (isIcon(icon)) return icon;
	const suggestion = closest(icon, ICONS);
	warn(
		`unknown icon "${icon}"${suggestion ? `, did you mean "${suggestion}"?` : ""}`,
	);
	return undefined;
}
