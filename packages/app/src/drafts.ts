import type { SourceFiles } from "@ontox/core";
import { useSyncExternalStore } from "react";

export interface Draft {
	id: string;
	name: string;
	/** Edited files. `before` is the official text the edit started from. */
	files: Record<string, { before: string; after: string }>;
}

/** Several ontologies can share an origin, for example on GitHub Pages. */
const KEY = `ontox:drafts:${window.location.pathname}`;

let cache: Draft[] | undefined;
const listeners = new Set<() => void>();

function readDrafts(): Draft[] {
	if (!cache) {
		try {
			cache = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Draft[];
		} catch {
			cache = [];
		}
	}
	return cache;
}

function writeDrafts(drafts: Draft[]) {
	localStorage.setItem(KEY, JSON.stringify(drafts));
	cache = drafts;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	const onStorage = (event: StorageEvent) => {
		if (event.key !== KEY) return;
		cache = undefined;
		listener();
	};
	listeners.add(listener);
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

export const useDrafts = () => useSyncExternalStore(subscribe, readDrafts);

export function createDraft(): Draft {
	const drafts = readDrafts();
	const taken = new Set(drafts.map((d) => d.name));
	let n = 1;
	while (taken.has(`Draft ${n}`)) n++;
	const draft: Draft = {
		id: Date.now().toString(36),
		name: `Draft ${n}`,
		files: {},
	};
	writeDrafts([...drafts, draft]);
	return draft;
}

export function deleteDraft(id: string) {
	writeDrafts(readDrafts().filter((d) => d.id !== id));
}

/** Saves an edit, or forgets it when the text is back to the original. */
export function editFile(
	draftId: string,
	file: string,
	official: string,
	after: string,
) {
	writeDrafts(
		readDrafts().map((draft) => {
			if (draft.id !== draftId) return draft;
			const { [file]: existing, ...files } = draft.files;
			const before = existing?.before ?? official;
			if (after !== before) files[file] = { before, after };
			return { ...draft, files };
		}),
	);
}

export function applyDraft(sources: SourceFiles, draft: Draft): SourceFiles {
	const files = { ...sources };
	for (const [file, { after }] of Object.entries(draft.files))
		files[file] = after;
	return files;
}
