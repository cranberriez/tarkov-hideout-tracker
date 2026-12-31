"use client";

import { useState } from "react";
import { ItemImage } from "@/components/entities/item-image";
import { HelpCircle, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { DemandReasonLine } from "../demand/DemandReasonLine";
import type { SaveReason } from "../demand/item-demand-model";
import { decisionAppearance } from "../../uploader/DecisionMarker";
import type { SurplusDecision } from "../../uploader/decision-model";
import {
	type InventorySplit,
	inventoryDisplayName,
	previewReasons,
	type InventoryRow as InventoryRowData,
} from "./inventory-model";

export function InventoryRow({
	row,
	onSetCount,
	onOpenItem,
	reasons,
	split,
	surplus,
}: {
	row: InventoryRowData;
	split?: InventorySplit;
	surplus: SurplusDecision;
	onSetCount: (key: "fir" | "nonFir", value: number) => void;
	onOpenItem?: () => void;
	/** Undefined until requirements load. */
	reasons?: readonly SaveReason[];
}) {
	const name = row.item?.name ?? "Unknown item";
	const label = row.item ? inventoryDisplayName(row.item) : name;
	const isEmpty = row.fir === 0 && row.nonFir === 0;
	const content = (
		<>
			{row.item ? <ItemImage item={row.item} size={88} /> : <HelpCircle size={48} aria-hidden="true" />}
			<span className="block w-full truncate text-sm font-semibold">{label}</span>
		</>
	);
	const headerClass = "flex w-full flex-col items-center gap-2 rounded bg-shadow/30 px-2 py-3";
	return (
		<li
			aria-label={row.item ? name : row.id}
			className={cn(
				"min-w-0 space-y-3 rounded-md border border-border-color bg-secondary/20 p-3",
				isEmpty && "opacity-60",
			)}
		>
			{onOpenItem ? (
				<button
					type="button"
					onClick={onOpenItem}
					aria-label={`Open ${name}`}
					title={name}
					className={cn(headerClass, "hover:bg-highlight/5 hover:text-brand")}
				>
					{content}
				</button>
			) : (
				<div className={headerClass}>{content}</div>
			)}
			<div className="grid grid-cols-2 gap-2">
				{(["fir", "nonFir"] as const).map((key) => (
					<div key={key} className="min-w-0">
						<CountStepper
							label={key === "fir" ? "FiR" : "Non-FiR"}
							labelClassName={key === "fir" ? "font-bold text-fir" : "text-muted-foreground"}
							value={row[key]}
							onChange={(value) => onSetCount(key, value)}
						/>
						{split && row[key] > 0 && (
							<div className="mt-2 flex flex-wrap justify-center gap-1">
								{split[key].keep > 0 && (
									<span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", decisionAppearance.KEEP.chip)}>
										Keep ×{split[key].keep}
									</span>
								)}
								{split[key].surplus > 0 && !surplus.pending && (
									<span
										title={surplus.why}
										className={cn(
											"rounded px-1.5 py-0.5 text-xs font-semibold",
											decisionAppearance[surplus.action].chip,
										)}
									>
										{surplus.action === "HOLD" ? "Wait" : "Sell"} ×{split[key].surplus}
									</span>
								)}
							</div>
						)}
					</div>
				))}
			</div>
			{!row.item ? (
				<p className="break-all text-xs text-muted-foreground">Not in current game data · {row.id}</p>
			) : isEmpty ? (
				<p className="text-center text-xs text-muted-foreground">None left · hidden next visit</p>
			) : (
				reasons && <ItemUses reasons={reasons} />
			)}
		</li>
	);
}

function ItemUses({ reasons }: { reasons: readonly SaveReason[] }) {
	const [expanded, setExpanded] = useState(false);
	if (!reasons.length) return <p className="text-[11px] text-muted-foreground">Not needed for hideout or quests</p>;
	const { visible, hidden } = previewReasons(reasons, expanded);
	return (
		<div className="leading-tight">
			<ul>
				{visible.map((reason) => (
					<DemandReasonLine key={`${reason.kind}:${reason.id}`} reason={reason} compact linked />
				))}
			</ul>
			{(hidden > 0 || expanded) && (
				<button
					type="button"
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
					className="ml-12 text-[11px] text-muted-foreground hover:text-foreground"
				>
					{expanded ? "Show less" : `+ ${hidden} more`}
				</button>
			)}
		</div>
	);
}

function CountStepper({
	label,
	labelClassName,
	value,
	onChange,
}: {
	label: string;
	labelClassName: string;
	value: number;
	onChange: (value: number) => void;
}) {
	const isNegative = value < 0;
	const stepperClass =
		"flex h-8 w-7 shrink-0 items-center justify-center text-muted-foreground hover:bg-highlight/5 hover:text-foreground disabled:opacity-30";
	return (
		<div className="flex flex-col items-center gap-1">
			<span className={cn("text-[10px] tracking-wider uppercase", labelClassName)}>{label}</span>
			<div
				className={cn(
					"flex max-w-full items-center overflow-hidden rounded border bg-shadow/40 focus-within:border-brand/50",
					isNegative ? "border-danger/60" : "border-highlight/10",
				)}
				title={isNegative ? "Negative balance: items were consumed that were never logged" : undefined}
			>
				{/* Steppers never create a negative balance; + moves an existing one back toward zero. */}
				<button
					type="button"
					aria-label={`Remove one ${label}`}
					disabled={value <= 0}
					onClick={() => onChange(value - 1)}
					className={stepperClass}
				>
					<Minus size={12} />
				</button>
				<input
					type="number"
					min="0"
					inputMode="numeric"
					aria-label={`${label} count`}
					aria-invalid={isNegative || undefined}
					value={value}
					onChange={(event) => onChange(Math.max(0, parseInt(event.target.value) || 0))}
					onFocus={(event) => event.currentTarget.select()}
					className={cn(
						"h-8 min-w-0 w-12 [appearance:textfield] bg-transparent text-center font-mono text-sm focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
						isNegative && "text-danger",
					)}
				/>
				<button
					type="button"
					aria-label={`Add one ${label}`}
					onClick={() => onChange(value + 1)}
					className={stepperClass}
				>
					<Plus size={12} />
				</button>
			</div>
		</div>
	);
}
