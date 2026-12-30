import type { KindInfo } from "@ontox/core";
import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "./icon.tsx";

/** Puts a kind's hue in scope for the `kind-ink`, `kind-wash` and `kind-line` utilities. */
export const hueStyle = (kind: KindInfo | undefined): CSSProperties =>
	({ "--hue": kind?.hue ?? 200 }) as CSSProperties;

/** The coloured square that stands for a kind everywhere in the site. */
export function KindMark({
	kind,
	size = "md",
}: {
	kind: KindInfo | undefined;
	size?: "sm" | "md" | "lg";
}) {
	return (
		<span
			style={hueStyle(kind)}
			title={kind?.label}
			className={clsx(
				"kind-ink kind-wash inline-grid shrink-0 place-items-center",
				size === "sm" && "size-5 rounded-[5px]",
				size === "md" && "size-6 rounded-md",
				size === "lg" && "size-9 rounded-lg",
			)}
		>
			<Icon
				name={kind?.icon ?? "tag"}
				size={{ sm: 12, md: 14, lg: 19 }[size]}
			/>
		</span>
	);
}

/** `subject ──verb──▶ object`: a relation, drawn the way it is read. */
export function Triple({
	subject,
	verb,
	object,
	className,
}: {
	subject?: ReactNode;
	verb: ReactNode;
	object?: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={clsx("flex min-w-0 flex-wrap items-center gap-y-1", className)}
		>
			{subject}
			<span className="flex items-center font-mono text-2xs text-muted">
				<span className="mx-1.5 h-px w-3 bg-edge" />
				{verb}
				<svg
					width="20"
					height="8"
					viewBox="0 0 20 8"
					className="mx-1.5 text-edge"
					aria-hidden
				>
					<path d="M0 4h14" stroke="currentColor" />
					<path d="M13 0.5 20 4l-7 3.5z" fill="currentColor" />
				</svg>
			</span>
			{object}
		</span>
	);
}
