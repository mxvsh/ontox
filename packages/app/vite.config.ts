import path from "node:path";
import { compileFolder, compileVersion } from "@ontox/core/node";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Serves an ontology while working on the app itself. Users get this from the CLI. */
function ontology(): Plugin {
	const root = path.resolve(
		import.meta.dirname,
		process.env.ONTOLOGY ?? "../../examples/bookings",
	);
	return {
		name: "ontology",
		apply: "serve",
		configureServer(server) {
			server.watcher.add(root);
			server.watcher.on("all", (_, file) => {
				if (file.startsWith(root)) server.ws.send({ type: "full-reload" });
			});
			server.middlewares.use(async (req, res, next) => {
				const { pathname } = new URL(req.url ?? "/", "http://localhost");
				const version = pathname.match(/^\/versions\/([\w.-]+)\.json$/)?.[1];
				if (pathname !== "/ontology.json" && !version) return next();
				try {
					const data = version
						? await compileVersion(root, version)
						: await compileFolder(root);
					res.setHeader("content-type", "application/json");
					res.end(JSON.stringify(data));
				} catch (error) {
					next(error);
				}
			});
		},
	};
}

export default defineConfig({
	// Relative, so that the built site works from any folder on any host.
	base: "./",
	plugins: [react(), tailwindcss(), ontology()],
	build: { chunkSizeWarningLimit: 1000 },
});
