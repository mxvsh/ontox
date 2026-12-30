import clsx from "clsx";
import { Check, Copy } from "lucide-react";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Button } from "./controls.tsx";

export function CopyButton({
	text,
	label = "Copy",
}: {
	text: string;
	label?: string;
}) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1500);
		return () => clearTimeout(timer);
	}, [copied]);
	return (
		<Button
			onClick={() =>
				navigator.clipboard.writeText(text).then(
					() => setCopied(true),
					() => setCopied(false),
				)
			}
		>
			{copied ? (
				<Check size={14} aria-hidden />
			) : (
				<Copy size={14} aria-hidden />
			)}
			{copied ? "Copied" : label}
		</Button>
	);
}

/** YAML with its original line numbers. */
export function YamlCode({
	text,
	firstLine = 1,
}: {
	text: string;
	firstLine?: number;
}) {
	return (
		<pre className="overflow-x-auto rounded-lg border bg-canvas py-3 font-mono text-xs leading-5">
			{text.split("\n").map((line, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity
				<div key={i} className="flex pr-4">
					<span className="w-10 shrink-0 pr-3 text-right text-faint select-none">
						{firstLine + i}
					</span>
					<code>{highlight(line)}</code>
				</div>
			))}
		</pre>
	);
}

/** Enough highlighting to scan a file: comments, keys and list dashes. */
function highlight(line: string): ReactNode {
	const comment = line.match(/^(.*?)((?:^|\s)#.*)$/);
	const [code, note] =
		comment && !/["']/.test(comment[1] ?? "")
			? [comment[1] ?? "", comment[2]]
			: [line, undefined];
	const parts = code.split(/((?:^|[\s{,])[\w-]+(?=:(?:\s|$)))/);
	return (
		<>
			{parts.map((part, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
				<Fragment key={i}>
					{i % 2 === 1 ? <span className="text-accent">{part}</span> : part}
				</Fragment>
			))}
			{note && <span className="text-faint italic">{note}</span>}
			{line === "" && " "}
		</>
	);
}

/** Unchanged lines to keep around each change. */
const CONTEXT = 3;

export function DiffCode({
	lines,
}: {
	lines: { type: "same" | "added" | "removed"; text: string }[];
}) {
	const near = lines.map((_, i) =>
		lines
			.slice(Math.max(0, i - CONTEXT), i + CONTEXT + 1)
			.some((line) => line.type !== "same"),
	);
	return (
		<pre className="overflow-x-auto rounded-lg border bg-canvas py-3 font-mono text-xs leading-5">
			{lines.map((line, i) => {
				if (!near[i])
					return near[i - 1] !== false ? (
						// biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity
						<div key={i} className="px-3 text-faint select-none">
							⋯
						</div>
					) : null;
				return (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity
						key={i}
						className={clsx(
							"min-w-fit px-3",
							line.type === "added" && "bg-wash",
							line.type === "removed" && "text-danger line-through opacity-80",
						)}
					>
						<span className="inline-block w-5 text-faint select-none">
							{{ same: " ", added: "+", removed: "−" }[line.type]}
						</span>
						{line.text || " "}
					</div>
				);
			})}
		</pre>
	);
}
