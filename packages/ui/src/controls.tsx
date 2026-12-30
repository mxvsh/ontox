import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

const buttonStyles = {
	solid: "bg-accent text-on-accent hover:opacity-90",
	outline: "border border-edge bg-surface text-ink hover:bg-sunken",
	ghost: "text-muted hover:bg-sunken hover:text-ink",
};

export interface ButtonStyle {
	variant?: keyof typeof buttonStyles;
	/** Square, for a lone icon. Needs an `aria-label`. */
	icon?: boolean;
}

/** For links that should look like buttons. */
export const buttonClass = ({ variant = "outline", icon }: ButtonStyle = {}) =>
	clsx(
		"inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-45",
		icon ? "w-8" : "px-3",
		buttonStyles[variant],
	);

export function Button({
	variant,
	icon,
	className,
	...props
}: ComponentProps<"button"> & ButtonStyle) {
	return (
		<button
			type="button"
			className={clsx(buttonClass({ variant, icon }), className)}
			{...props}
		/>
	);
}

export const inputClass =
	"h-8 w-full rounded-md border border-edge bg-surface px-2.5 text-sm text-ink placeholder:text-faint";

/** One choice out of a few, all visible. */
export function Segmented<T extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: T;
	options: { value: T; label: ReactNode }[];
	onChange: (value: T) => void;
}) {
	return (
		<fieldset
			aria-label={label}
			className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md border bg-sunken p-0.5"
		>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={option.value === value}
					onClick={() => onChange(option.value)}
					className="h-full cursor-pointer rounded-[5px] px-2.5 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_oklch(0_0_0/0.12)]"
				>
					{option.label}
				</button>
			))}
		</fieldset>
	);
}

const statusTones: Record<string, string> = {
	approved: "text-accent",
	accepted: "text-accent",
	active: "text-accent",
	stable: "text-accent",
	passing: "text-accent",
	done: "text-accent",
	draft: "text-caution",
	proposed: "text-caution",
	open: "text-caution",
	review: "text-caution",
	pending: "text-caution",
	deprecated: "text-danger",
	superseded: "text-danger",
	rejected: "text-danger",
	failing: "text-danger",
};

export function Status({ value }: { value: string }) {
	const tone = statusTones[value.toLowerCase()] ?? "text-muted";
	return (
		<span
			className={clsx(
				"inline-flex shrink-0 items-center gap-1.5 text-xs font-medium",
				tone,
			)}
		>
			<span className="size-1.5 rounded-full bg-current" />
			{value}
		</span>
	);
}

export function Badge({
	children,
	tone = "muted",
}: {
	children: ReactNode;
	tone?: "muted" | "accent" | "caution" | "danger";
}) {
	return (
		<span
			className={clsx(
				"inline-flex h-5 shrink-0 items-center rounded border px-1.5 text-2xs font-medium",
				tone === "muted" && "bg-sunken text-muted",
				tone === "accent" && "border-transparent bg-wash text-accent",
				tone === "caution" && "border-current/30 text-caution",
				tone === "danger" && "border-current/30 text-danger",
			)}
		>
			{children}
		</span>
	);
}

export function Empty({
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
}) {
	return (
		<div className="rounded-lg border border-dashed border-edge px-6 py-12 text-center">
			<p className="font-medium">{title}</p>
			{children && (
				<p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p>
			)}
		</div>
	);
}
