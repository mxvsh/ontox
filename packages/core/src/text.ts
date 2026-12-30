/** `StaffMember`, `staff_member` and `Staff Member` all become `staff-member`. */
export function slug(text: string): string {
	return text
		.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1-$2")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, "-")
		.replace(/^-+|-+$/g, "");
}

/** `madeBy` → `made by`. Acronyms such as `GDPR` keep their case. */
export function humanize(text: string): string {
	return text
		.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2")
		.replace(/[_-]+/g, " ")
		.trim()
		.replace(/(?<!\p{L})\p{Lu}(?!\p{Lu})/gu, (c) => c.toLowerCase());
}

/** `staff-member` → `Staff member` */
export function titleize(text: string): string {
	const words = humanize(text);
	return words.charAt(0).toUpperCase() + words.slice(1);
}

export function pluralize(word: string): string {
	if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
	if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
	return `${word}s`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Scalars as text; anything structured is ignored. */
export function toText(value: unknown): string | undefined {
	if (typeof value === "string") return value.trim() || undefined;
	if (typeof value === "number" || typeof value === "boolean")
		return String(value);
	return undefined;
}

export function toList(value: unknown): unknown[] {
	if (value === undefined || value === null) return [];
	return Array.isArray(value) ? value : [value];
}

export function toTextList(value: unknown): string[] {
	return toList(value).flatMap((item) => {
		const text = toText(item);
		if (text) return [text];
		// `- Must be paid: before the visit` parses as a one-key map. Keep the sentence.
		if (isRecord(item)) {
			const named = toText(item.name) ?? toText(item.rule);
			const detail = toText(item.definition) ?? toText(item.description);
			if (named) return [detail ? `${named}: ${detail}` : named];
			return Object.entries(item).map(([k, v]) => {
				const detail = toText(v);
				return detail ? `${k}: ${detail}` : k;
			});
		}
		return [];
	});
}

/** The closest candidate, if it is close enough to be a likely typo. */
export function closest(
	word: string,
	candidates: Iterable<string>,
): string | undefined {
	const target = word.toLowerCase();
	let best: string | undefined;
	let bestDistance = Math.max(1, Math.floor(word.length / 3)) + 1;
	for (const candidate of candidates) {
		const distance = editDistance(target, candidate.toLowerCase());
		if (distance < bestDistance) {
			best = candidate;
			bestDistance = distance;
		}
	}
	return best;
}

function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			row[j] = Math.min(
				(row[j - 1] ?? 0) + 1,
				(previous[j] ?? 0) + 1,
				(previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
			);
		}
		previous = row;
	}
	return previous[b.length] ?? 0;
}
