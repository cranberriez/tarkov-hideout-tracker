"use client";

import { useId, useRef, useState } from "react";
import { FilterCheckbox } from "@/components/ui/FilterCheckbox";
import { ArrowDown, ArrowUp, Grid3X3, List, Settings } from "lucide-react";
import {
	FilterBar,
	FILTER_MENU_SURFACE,
	FilterPanel,
	FilterPanelButton,
	FilterSection,
	FilterRadioGroup,
	FilterSearchInput,
} from "@/components/ui/filter-bar";
import { FilterMenuItem, FilterMultiSelect } from "@/components/ui/filter-multi-select";
import type { InventorySort } from "./inventory-model";

import { GRID_COLUMNS, type InventoryOptions } from "./inventory-options";
const sorts: Record<InventorySort, string> = { name: "Name", total: "Count", value: "Unit value" };

export function InventoryToolbar({
	tools,
	options,
	update,
	query,
	onQuery,
	onSort,
	waiting,
}: {
	tools: React.ReactNode;
	options: InventoryOptions;
	update: (patch: Partial<InventoryOptions>) => void;
	query: string;
	onQuery: (value: string) => void;
	onSort: (sort: InventorySort) => void;
	waiting: boolean;
}) {
	const [open, setOpen] = useState(false);
	const panelId = useId();
	const trigger = useRef<HTMLButtonElement>(null);
	const { sort, ascending } = options;
	const Direction = ascending ? ArrowUp : ArrowDown;
	return (
		<div
			className="relative mb-4"
			onKeyDown={(event) => {
				if (open && event.key === "Escape") {
					setOpen(false);
					trigger.current?.focus();
				}
			}}
		>
			<FilterBar aria-label="Inventory filters">
				<FilterMultiSelect
					label="Sort inventory"
					summary={
						<>
							<Direction size={14} />
							{sorts[sort]}
						</>
					}
					contentClassName="w-52 p-2"
				>
					{(Object.keys(sorts) as InventorySort[]).map((key) => (
						<FilterMenuItem
							key={key}
							disabled={key === "value" && waiting}
							onSelect={() => onSort(key)}
							className={sort === key ? "justify-between p-2 text-brand" : "p-2"}
						>
							{sorts[key]}
							{sort === key && (
								<>
									<Direction size={14} />
									<span className="sr-only">{ascending ? "Ascending" : "Descending"}, select to reverse</span>
								</>
							)}
						</FilterMenuItem>
					))}
				</FilterMultiSelect>
				<FilterSearchInput
					label="Filter inventory"
					placeholder="Search inventory…"
					value={query}
					onValueChange={onQuery}
				/>
				<FilterRadioGroup
					label="Inventory view"
					value={options.grid ? "grid" : "list"}
					onValueChange={(value) => update({ grid: value === "grid" })}
					options={[
						{
							value: "list",
							label: "List",
							icon: (
								<>
									<List size={14} />
									List
								</>
							),
						},
						{
							value: "grid",
							label: "Stash grid",
							icon: (
								<>
									<Grid3X3 size={14} />
									Stash grid
								</>
							),
						},
					]}
					className="whitespace-nowrap"
				/>
				{tools}
				<FilterPanelButton
					ref={trigger}
					open={open}
					panelId={panelId}
					aria-label="Inventory settings"

					onClick={() => setOpen(!open)}
				>
					<Settings size={16} aria-hidden />
				</FilterPanelButton>
			</FilterBar>
			<FilterPanel
				id={panelId}
				open={open}
				onOpenChange={setOpen}
				className="left-auto right-0 top-full mt-3 origin-top-right"
			>
				<aside aria-label="Inventory settings" className={FILTER_MENU_SURFACE + " max-h-[70dvh] overflow-y-auto"}>
					<header className="mb-4 flex items-center justify-between text-sm font-semibold">
						Inventory settings <Settings size={15} className="text-subtle-foreground" aria-hidden />
					</header>
					<div className="space-y-4">
						<FilterSection title="Display">
							<div className="space-y-1">
								<FilterCheckbox
									id={panelId + "-hide"}
									label="Hide sell-only items"
									checked={options.hideSell}
									onCheckedChange={(hideSell) => update({ hideSell })}
								/>
							</div>
						</FilterSection>
						<FilterSection title="Stash grid">
							<div className="space-y-1">
								<FilterCheckbox
									id={panelId + "-markers"}
									label="Show use indicators"
									checked={options.markers}
									onCheckedChange={(markers) => update({ markers })}
								/>
								<FilterCheckbox
									id={panelId + "-needed"}
									label="Show missing checklist items"
									checked={options.needed}
									onCheckedChange={(needed) => update({ needed, grid: true })}
								/>
								<p className="pr-1 pb-1 pl-7 text-xs font-normal text-muted-foreground">
									This list follows your settings on the Items page. If an item is missing, check your filters there.
								</p>
								<FilterCheckbox
									id={panelId + "-split"}
									label="Separate FiR and non-FiR stacks"
									checked={options.separate}
									onCheckedChange={(separate) => update({ separate, grid: true })}
								/>
							</div>
						</FilterSection>
						<FilterSection title="Grid width">
							<FilterRadioGroup
								label="Grid width"
								value={String(options.columns)}
								onValueChange={(value) =>
									update({ columns: GRID_COLUMNS.find((width) => String(width) === value) ?? 10, grid: true })
								}
								options={GRID_COLUMNS.map((columns) => ({ value: String(columns), label: columns + " tiles" }))}
							/>
						</FilterSection>
					</div>
				</aside>
			</FilterPanel>
		</div>
	);
}
