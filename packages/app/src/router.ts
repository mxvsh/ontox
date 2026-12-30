import { useMemo, useSyncExternalStore } from "react";

/*
 * Routes live in the hash. A static host only ever has to serve index.html,
 * so deep links work without rewrite rules and from any subfolder.
 *
 *   #/<section>/<rest>?v=<version>&sel=<node or edge>&…
 */

export interface Route {
	path: string;
	params: URLSearchParams;
}

type Params = Record<string, string | undefined>;

function read(hash: string): Route {
	const [path = "", query] = hash.replace(/^#/, "").split("?");
	return {
		path: decodeURI(path).replace(/^\/+|\/+$/g, ""),
		params: new URLSearchParams(query),
	};
}

function write(path: string, params: URLSearchParams): string {
	const query = params.toString();
	return `#/${encodeURI(path)}${query ? `?${query}` : ""}`;
}

function assign(params: URLSearchParams, changes: Params): URLSearchParams {
	for (const [key, value] of Object.entries(changes)) {
		if (value === undefined || value === "") params.delete(key);
		else params.set(key, value);
	}
	return params;
}

const listeners = new Set<() => void>();

// One listener for everyone. With one each, React renders in between them, and
// a page would see the new route before the panel beside it does.
window.addEventListener("hashchange", () => {
	for (const listener of listeners) listener();
});

function subscribe(onChange: () => void) {
	listeners.add(onChange);
	return () => {
		listeners.delete(onChange);
	};
}

export function useRoute(): Route {
	const hash = useSyncExternalStore(subscribe, () => window.location.hash);
	return useMemo(() => read(hash), [hash]);
}

/** Link to another page. The chosen version always comes along. */
export function pageHref(path: string, params: Params = {}): string {
	const version = read(window.location.hash).params.get("v") ?? undefined;
	return write(path, assign(new URLSearchParams(), { v: version, ...params }));
}

/** Link to the current page with some parameters changed. */
export function paramsHref(changes: Params): string {
	const { path, params } = read(window.location.hash);
	return write(path, assign(params, changes));
}

/** Opens a definition or relation in the panel beside the current page. */
export const selectHref = (id: string | undefined) =>
	paramsHref({ sel: id, tab: undefined });

export function navigate(href: string) {
	window.location.hash = href;
}

/** For typing and toggles, which shouldn't fill the browser history. */
export function replace(href: string) {
	window.history.replaceState(null, "", href);
	window.dispatchEvent(new HashChangeEvent("hashchange"));
}
