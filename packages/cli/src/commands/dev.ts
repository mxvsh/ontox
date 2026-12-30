import { spawn } from "node:child_process";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import path from "node:path";
import { compileFolder, compileVersion, isVersionId } from "@ontox/core/node";
import {
	CliError,
	describeProblems,
	printDiagnostics,
	style,
	summarize,
} from "../output.ts";
import { appFolder, loadOntology, openFolder } from "../project.ts";

const TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".woff2": "font/woff2",
};

export async function dev(
	folder: string,
	options: { port?: string; open?: boolean },
) {
	const root = await openFolder(folder);
	const ontology = await loadOntology(root);
	const wanted = options.port === undefined ? undefined : Number(options.port);
	if (
		wanted !== undefined &&
		!(Number.isInteger(wanted) && wanted > 0 && wanted < 65536)
	)
		throw new CliError(`"${options.port}" isn't a port number.`);

	const { server, notify } = createDevServer(root);
	const port = await listen(server, wanted ?? 4400, wanted === undefined);
	const url = `http://localhost:${port}`;

	printDiagnostics(ontology.diagnostics);
	console.log(`${style.green("✓")} ${summarize(ontology)}

  ${style.cyan(url)}

${style.dim(`Watching ${root}. Press Ctrl+C to stop.`)}`);
	if (options.open) openBrowser(url);

	let timer: NodeJS.Timeout | undefined;
	watch(root, { recursive: true }, (_, file) => {
		const isPublished = file?.startsWith(path.join(".ontox", "versions"));
		if (file && !isPublished && !/\.(ya?ml|md)$/i.test(file)) return;
		clearTimeout(timer);
		// Editors often write a file in several steps.
		timer = setTimeout(async () => {
			try {
				const { diagnostics, ...rest } = await compileFolder(root);
				const time = new Date().toLocaleTimeString();
				console.log(
					`${style.dim(time)} ${file ?? "Files"} changed: ${describeProblems(diagnostics) || summarize({ ...rest, diagnostics })}`,
				);
				printDiagnostics(diagnostics);
				notify();
			} catch (error) {
				console.error(style.red(String(error)));
			}
		}, 60);
	});
}

export function createDevServer(root: string) {
	const clients = new Set<ServerResponse>();

	const handle = async (req: IncomingMessage, res: ServerResponse) => {
		const { pathname } = new URL(req.url ?? "/", "http://localhost");
		if (pathname === "/ontox-events") {
			res.writeHead(200, {
				"content-type": "text/event-stream",
				"cache-control": "no-cache",
			});
			res.write("\n");
			clients.add(res);
			req.on("close", () => clients.delete(res));
			return;
		}
		if (pathname === "/ontology.json")
			return sendJson(res, { ...(await compileFolder(root)), live: true });
		const version = pathname.match(/^\/versions\/(.+)\.json$/)?.[1];
		if (version && isVersionId(version))
			return sendJson(res, await compileVersion(root, version));

		const file = path.join(
			appFolder,
			pathname === "/" ? "index.html" : decodeURIComponent(pathname),
		);
		if (!file.startsWith(appFolder + path.sep)) throw notFound();
		const body = await readFile(file);
		res.writeHead(200, {
			"content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
		});
		res.end(body);
	};

	const server = createServer((req, res) => {
		handle(req, res).catch((error: NodeJS.ErrnoException) => {
			const missing = error.code === "ENOENT" || error.code === "EISDIR";
			if (!missing) console.error(error);
			res.writeHead(missing ? 404 : 500, { "content-type": "text/plain" });
			res.end(
				missing ? "Not found" : "Something went wrong. See the terminal.",
			);
		});
	});

	return {
		server,
		notify: () => {
			for (const client of clients) client.write("data: changed\n\n");
		},
	};
}

const notFound = () =>
	Object.assign(new Error("Not found"), { code: "ENOENT" });

function sendJson(res: ServerResponse, data: unknown) {
	res.writeHead(200, {
		"content-type": TYPES[".json"],
		"cache-control": "no-cache",
	});
	res.end(JSON.stringify(data));
}

/** Local only. Tries the next ports when the default one is busy. */
export async function listen(
	server: Server,
	port: number,
	flexible: boolean,
): Promise<number> {
	for (let attempt = port; ; attempt++) {
		const error = await new Promise<NodeJS.ErrnoException | undefined>(
			(resolve) => {
				server.once("error", resolve);
				server.listen(attempt, "localhost", () => {
					server.off("error", resolve);
					resolve(undefined);
				});
			},
		);
		if (!error) {
			const address = server.address();
			return typeof address === "object" && address ? address.port : attempt;
		}
		if (error.code !== "EADDRINUSE") throw error;
		if (!flexible || attempt >= port + 20)
			throw new CliError(`Port ${attempt} is already in use.`);
	}
}

function openBrowser(url: string) {
	const [command, ...args] =
		process.platform === "darwin"
			? ["open", url]
			: process.platform === "win32"
				? ["cmd", "/c", "start", "", url]
				: ["xdg-open", url];
	spawn(command as string, args, { stdio: "ignore", detached: true })
		.on("error", () => {})
		.unref();
}
