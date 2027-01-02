"use client";

import { useState } from "react";
import { Minus, Package, Plus, RotateCcw } from "lucide-react";
import type { NeedBreakdown } from "@/lib/utils/item-needs";
import { ItemDetailSection } from "./ItemDetailSection";

interface ItemDetailInventoryProps {
	owned: { have: number; haveFir: number };
	needs: NeedBreakdown | null;
	disabled: boolean;
	onSave: (counts: ItemDetailInventoryProps["owned"]) => void;
	onReset?: () => void;
}

function remainingLabel(needs: NeedBreakdown | null) {
	if (!needs || needs.effectiveHave <= 0) return null;
	if (needs.isSatisfied) return "Covered";
	if (!needs.neededFir) return `${needs.neededTotal} left`;
	if (!needs.neededNonFir) return `${needs.neededFir} FiR left`;
	return `${needs.neededTotal} left · ${needs.neededFir} FiR`;
}

export function ItemDetailInventory({ owned, needs, disabled, onSave, onReset }: ItemDetailInventoryProps) {
	const remaining = remainingLabel(needs);
	return (
		<ItemDetailSection
			title="Inventory"
			icon={Package}
			aside={
				<div className="flex h-4 min-w-0 items-center gap-2 text-xs">
					<span
						role="status"
						title={remaining ?? undefined}
						className={`truncate tabular-nums ${needs?.isSatisfied ? "text-brand" : "text-muted-foreground"}`}
					>
						{remaining}
					</span>
					{onReset && (
						<button
							type="button"
							onClick={onReset}
							title="Restore both counts to their values before your edits"
							aria-label="Reset inventory changes for this item"
							className="flex h-6 shrink-0 items-center gap-1 rounded px-1 text-muted-foreground hover:bg-highlight/5 hover:text-foreground focus-visible:outline-brand"
						>
							<RotateCcw size={12} /> Reset
						</button>
					)}
				</div>
			}
		>
			<div className="space-y-2">
				<CountControl
					label="Standard"
					value={owned.have}
					disabled={disabled}
					onChange={(have) => onSave({ ...owned, have })}
				/>
				<CountControl
					label="Found in raid"
					value={owned.haveFir}
					disabled={disabled}
					onChange={(haveFir) => onSave({ ...owned, haveFir })}
					fir
				/>
			</div>
		</ItemDetailSection>
	);
}

function CountControl({
	label,
	value,
	onChange,
	disabled,
	fir = false,
}: {
	label: string;
	value: number;
	onChange: (value: number) => void;
	disabled: boolean;
	fir?: boolean;
}) {
	const [empty, setEmpty] = useState(false);

	return (
		<div className="flex items-center justify-between gap-3 px-1 py-1">
			<div className="flex items-center gap-2 pl-1 text-sm text-foreground">
				<span className={`h-2 w-2 rounded-full ${fir ? "bg-fir" : "bg-success"}`} />
				{label}
			</div>
			<div className="flex items-center overflow-hidden rounded-lg bg-highlight/5">
				<button
					type="button"
					disabled={disabled || value <= 0}
					onClick={() => onChange(value - 1)}
					className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-highlight/5 hover:text-foreground"
					aria-label={`Remove one ${label.toLowerCase()} item`}
				>
					<Minus size={13} />
				</button>
				<input
					type="number"
					min={0}
					disabled={disabled}
					value={empty && value === 0 ? "" : value}
					onBlur={() => setEmpty(false)}
					onChange={({ currentTarget }) => {
						if (currentTarget.validity.badInput) return;
						const blank = currentTarget.value === "";
						const next = blank ? 0 : currentTarget.valueAsNumber;
						if (!Number.isSafeInteger(next) || next < 0) return;
						setEmpty(blank);
						onChange(next);
					}}
					className="h-8 w-12 bg-transparent text-center font-mono text-sm font-semibold text-foreground outline-none focus:bg-highlight/5"
					aria-label={`${label} item count`}
				/>
				<button
					type="button"
					disabled={disabled || value >= Number.MAX_SAFE_INTEGER}
					onClick={() => onChange(value + 1)}
					className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-highlight/5 hover:text-foreground"
					aria-label={`Add one ${label.toLowerCase()} item`}
				>
					<Plus size={13} />
				</button>
			</div>
		</div>
	);
}
