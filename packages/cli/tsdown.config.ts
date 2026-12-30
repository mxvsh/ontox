import { cp } from "node:fs/promises";
import { defineConfig } from "tsdown";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
	entry: ["src/index.ts"],
	format: "esm",
	platform: "node",
	target: "node22",
	dts: false,
	fixedExtension: false,
	// Everything is bundled, so `npx ontox` downloads one package and nothing else.
	deps: { alwaysBundle: [/.*/], onlyBundle: false },
	define: { __VERSION__: JSON.stringify(pkg.version) },
	hooks: {
		"build:done": async () => {
			await cp("../app/dist", "dist/app", { recursive: true });
			await cp("../../examples/bookings", "dist/template", { recursive: true });
			await cp("../../skills/ontox/SKILL.md", "dist/SKILL.md");
		},
	},
});
