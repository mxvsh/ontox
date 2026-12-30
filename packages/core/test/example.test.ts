import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	compileFolder,
	compileVersion,
	listVersions,
	saveVersion,
} from "../src/node.ts";

const example = path.resolve(import.meta.dir, "../../../examples/bookings");
const folder = await mkdtemp(path.join(tmpdir(), "ontox-"));
afterAll(() => rm(folder, { recursive: true }));

test("the example has no problems", async () => {
	const o = await compileFolder(example);
	expect(o.diagnostics).toEqual([]);
	expect(o.skipped).toEqual([]);
	expect(o.nodes.length).toBeGreaterThan(20);
});

test("a published version stays the same when the files change", async () => {
	const file = path.join(folder, "booking.yml");
	await writeFile(file, "name: Booking\ndefinition: Before.");
	await saveVersion(folder, "v1.0", await compileFolder(folder));
	await writeFile(file, "name: Booking\ndefinition: After.");

	const current = await compileFolder(folder);
	const published = await compileVersion(folder, "v1.0");
	expect(current.nodes[0]?.definition).toBe("After.");
	expect(published.nodes[0]?.definition).toBe("Before.");
	expect(published.version?.id).toBe("v1.0");
	expect((await listVersions(folder)).map((v) => v.id)).toEqual(["v1.0"]);
	expect(saveVersion(folder, "v1.0", current)).rejects.toThrow("EEXIST");
});
