import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Tests run what is published: the built file, with Node.
const cli = path.resolve(import.meta.dir, "../dist/index.js");
let cwd: string;

beforeAll(async () => {
	if (!existsSync(cli)) throw new Error("Run `bun run build` first");
	cwd = await mkdtemp(path.join(tmpdir(), "ontox-cli-"));
});
afterAll(() => rm(cwd, { recursive: true }));

function ontox(...args: string[]) {
	const result = spawnSync("node", [cli, ...args], {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NO_COLOR: "1" },
	});
	return { code: result.status, text: result.stdout + result.stderr };
}

const read = (file: string) => readFile(path.join(cwd, file), "utf8");

describe("from init to a published site", () => {
	test("init copies the example once", () => {
		expect(ontox("init", "demo").code).toBe(0);
		expect(ontox("init", "demo")).toMatchObject({
			code: 1,
			text: expect.stringContaining("already has files"),
		});
	});

	test("check passes on the example", () => {
		expect(ontox("check", "demo", "--strict")).toMatchObject({
			code: 0,
			text: expect.stringContaining("no problems"),
		});
	});

	test("publish saves a version and won't replace it by accident", () => {
		expect(ontox("publish", "v1.0", "demo").code).toBe(0);
		expect(ontox("publish", "v1.0", "demo").code).toBe(1);
		expect(ontox("publish", "v1.0", "demo", "--force").code).toBe(0);
		expect(ontox("publish", "../oops", "demo").code).toBe(1);
	});

	test("build writes a site with relative paths only", async () => {
		expect(ontox("build", "demo", "--out", "site").code).toBe(0);
		const page = await read("site/index.html");
		expect(page).toContain("<title>Bookings</title>");
		expect(page).not.toMatch(/(src|href)="\//);
		expect(JSON.parse(await read("site/ontology.json")).versions).toHaveLength(
			1,
		);
		expect(JSON.parse(await read("site/versions/v1.0.json")).version.id).toBe(
			"v1.0",
		);
		expect(ontox("build", "demo", "--out", "site").code).toBe(0);
	});
});

describe("staying safe", () => {
	test("build leaves folders it didn't write alone", async () => {
		await mkdir(path.join(cwd, "photos"));
		await writeFile(path.join(cwd, "photos/cat.txt"), "meow");
		expect(ontox("build", "demo", "--out", "photos").code).toBe(1);
		expect(await read("photos/cat.txt")).toBe("meow");
	});

	test("build refuses to write over the ontology, even with --force", async () => {
		for (const out of ["demo", "."])
			expect(ontox("build", "demo", "--out", out, "--force").code).toBe(1);
		expect(existsSync(path.join(cwd, "demo/domains.yml"))).toBe(true);
	});

	test("a title can't break out of the page", async () => {
		await mkdir(path.join(cwd, "odd"));
		await writeFile(
			path.join(cwd, "odd/ontox.config.yml"),
			`title: "</title><script>$&"`,
		);
		await writeFile(path.join(cwd, "odd/a.yml"), "name: A\ndefinition: x");
		expect(ontox("build", "odd", "--out", "odd-site").code).toBe(0);
		expect(await read("odd-site/index.html")).not.toContain(
			"</title><script>$",
		);
	});
});

test("problems are reported with file and line, and fail the check", async () => {
	await mkdir(path.join(cwd, "broken"));
	await writeFile(
		path.join(cwd, "broken/invoice.yml"),
		"name: Invoice\ndefinition: x\nrelations:\n  - paidWith: Payment",
	);
	const { code, text } = ontox("check", "broken");
	expect(code).toBe(1);
	expect(text).toContain("invoice.yml");
	expect(text).toMatch(/4\s+"paidWith" points to "Payment"/);
	expect(ontox("build", "broken", "--out", "never").code).toBe(1);
	expect(existsSync(path.join(cwd, "never"))).toBe(false);
});

test("mistakes get an explanation, not a stack trace", async () => {
	await mkdir(path.join(cwd, "empty"));
	for (const args of [
		["nope"],
		["dev", "missing"],
		["check", "empty"],
		["dev", "demo", "--port", "x"],
		["check", "--what"],
		["publish"],
	]) {
		const { code, text } = ontox(...args);
		expect(code).toBe(1);
		expect(text).not.toContain("    at ");
	}
	expect(ontox("--help").code).toBe(0);
	expect(ontox("--version").text).toMatch(/^\d+\.\d+\.\d+/);
});

test("skill prints the guide without its header", () => {
	const { code, text } = ontox("skill");
	expect(code).toBe(0);
	expect(text).toStartWith("# ontox\n");
	expect(text).toContain("## Kinds");
});

test("dev serves the site and announces changes", async () => {
	const child = spawn("node", [cli, "dev", "demo", "--port", "45871"], { cwd });
	try {
		await new Promise<void>((resolve, reject) => {
			child.stdout.on("data", (chunk) => {
				if (String(chunk).includes("localhost:45871")) resolve();
			});
			child.on("exit", () => reject(new Error("dev stopped")));
		});
		const base = "http://localhost:45871";
		const page = await fetch(base);
		expect(page.headers.get("content-type")).toContain("text/html");
		expect((await (await fetch(`${base}/ontology.json`)).json()).live).toBe(
			true,
		);
		expect((await fetch(`${base}/versions/v1.0.json`)).status).toBe(200);
		expect((await fetch(`${base}/versions/v9.json`)).status).toBe(404);
		expect((await fetch(`${base}/%2e%2e%2findex.js`)).status).toBe(404);

		const events = await fetch(`${base}/ontox-events`);
		const reader = events.body?.getReader();
		await reader?.read();
		await new Promise((resolve) => setTimeout(resolve, 300));
		await writeFile(
			path.join(cwd, "demo/new.yml"),
			"name: Brand new\ndefinition: x",
		);
		const next = await reader?.read();
		expect(new TextDecoder().decode(next?.value)).toContain("changed");
		const { nodes } = await (await fetch(`${base}/ontology.json`)).json();
		expect(nodes.map((n: { name: string }) => n.name)).toContain("Brand new");
	} finally {
		child.removeAllListeners("exit");
		child.kill();
	}
}, 15_000);
