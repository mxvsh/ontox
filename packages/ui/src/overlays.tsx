import { Combobox } from "@base-ui/react/combobox";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import clsx from "clsx";
import { Check, ChevronsUpDown } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { inputClass } from "./controls.tsx";

const popup =
	"rounded-lg border bg-surface text-ink shadow-float outline-none transition-[opacity,translate] duration-100 data-ending-style:-translate-y-1 data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0";

export function Tabs({
	value,
	onChange,
	tabs,
	children,
}: {
	value: string;
	onChange: (value: string) => void;
	tabs: { value: string; label: string; count?: number }[];
	/** The content of the current tab. */
	children: ReactNode;
}) {
	return (
		<BaseTabs.Root
			value={value}
			onValueChange={(next) => onChange(String(next))}
			className="flex min-h-0 flex-1 flex-col"
		>
			<BaseTabs.List className="relative flex shrink-0 gap-4 overflow-x-auto border-b px-5">
				{tabs.map((tab) => (
					<BaseTabs.Tab
						key={tab.value}
						value={tab.value}
						className="flex h-9 shrink-0 cursor-pointer items-center gap-1 text-sm text-muted transition-colors hover:text-ink data-active:font-medium data-active:text-ink"
					>
						{tab.label}
						{tab.count !== undefined && (
							<span className="text-2xs tabular-nums text-faint">
								{tab.count}
							</span>
						)}
					</BaseTabs.Tab>
				))}
				<BaseTabs.Indicator className="absolute bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) bg-accent transition-all duration-150" />
			</BaseTabs.List>
			<BaseTabs.Panel
				value={value}
				className="min-h-0 flex-1 overflow-y-auto px-5 py-5 outline-none"
			>
				{children}
			</BaseTabs.Panel>
		</BaseTabs.Root>
	);
}

export function Menu({
	trigger,
	children,
}: {
	trigger: ReactElement;
	children: ReactNode;
}) {
	return (
		<BaseMenu.Root>
			<BaseMenu.Trigger render={trigger} />
			<BaseMenu.Portal>
				<BaseMenu.Positioner sideOffset={4} align="start" className="z-50">
					<BaseMenu.Popup
						className={clsx(
							popup,
							"max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto p-1",
						)}
					>
						{children}
					</BaseMenu.Popup>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.Root>
	);
}

export function MenuGroup({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<BaseMenu.Group className="not-first:mt-1 not-first:border-t not-first:pt-1">
			<BaseMenu.GroupLabel className="px-2 pt-1.5 pb-1 text-2xs font-medium text-faint">
				{label}
			</BaseMenu.GroupLabel>
			{children}
		</BaseMenu.Group>
	);
}

export function MenuItem({
	children,
	hint,
	selected,
	onSelect,
}: {
	children: ReactNode;
	hint?: ReactNode;
	selected?: boolean;
	onSelect: () => void;
}) {
	return (
		<BaseMenu.Item
			onClick={onSelect}
			className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm outline-none select-none data-highlighted:bg-sunken"
		>
			<Check
				size={14}
				className={clsx("shrink-0 text-accent", !selected && "invisible")}
				aria-hidden
			/>
			<span className="flex-1 truncate">{children}</span>
			{hint && <span className="text-xs text-faint">{hint}</span>}
		</BaseMenu.Item>
	);
}

export function Dialog({
	open,
	onOpenChange,
	title,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Read by screen readers. Not shown. */
	title: string;
	children: ReactNode;
}) {
	return (
		<BaseDialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.2_0.02_200/0.35)] transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0" />
				<BaseDialog.Popup
					className={clsx(
						popup,
						"fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden",
					)}
				>
					<BaseDialog.Title className="sr-only">{title}</BaseDialog.Title>
					{children}
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

export interface PickerItem {
	value: string;
	label: string;
	icon?: ReactNode;
}

/** A select you can type in. */
export function Picker({
	label,
	placeholder,
	items,
	value,
	onChange,
	className,
}: {
	label: string;
	placeholder: string;
	items: PickerItem[];
	value: string | undefined;
	onChange: (value: string | undefined) => void;
	className?: string;
}) {
	const selected = items.find((item) => item.value === value) ?? null;
	return (
		<Combobox.Root
			items={items}
			value={selected}
			onValueChange={(item: PickerItem | null) => onChange(item?.value)}
			isItemEqualToValue={(a: PickerItem, b: PickerItem) => a.value === b.value}
		>
			<Combobox.InputGroup className={clsx("relative", className)}>
				<Combobox.Input
					aria-label={label}
					placeholder={placeholder}
					className={clsx(inputClass, "pr-8")}
				/>
				<Combobox.Trigger
					aria-label={`Show options for ${label}`}
					className="absolute inset-y-0 right-0 grid w-8 cursor-pointer place-items-center text-faint"
				>
					<ChevronsUpDown size={14} aria-hidden />
				</Combobox.Trigger>
			</Combobox.InputGroup>
			<Combobox.Portal>
				<Combobox.Positioner sideOffset={4} align="start" className="z-50">
					<Combobox.Popup
						className={clsx(
							popup,
							"w-(--anchor-width) min-w-56 overflow-hidden",
						)}
					>
						<Combobox.Empty>
							<div className="px-3 py-3 text-sm text-muted">Nothing found</div>
						</Combobox.Empty>
						<Combobox.List className="max-h-[min(20rem,var(--available-height))] scroll-py-1 overflow-y-auto p-1 data-empty:p-0">
							{(item: PickerItem) => (
								<Combobox.Item
									key={item.value}
									value={item}
									className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm outline-none select-none data-highlighted:bg-sunken data-selected:font-medium"
								>
									{item.icon}
									<span className="truncate">{item.label}</span>
								</Combobox.Item>
							)}
						</Combobox.List>
					</Combobox.Popup>
				</Combobox.Positioner>
			</Combobox.Portal>
		</Combobox.Root>
	);
}
