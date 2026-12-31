"use client";
import { useState, useEffect, useEffectEvent } from "react";
import { Trash2, Wrench, Undo2, X, ListX } from "lucide-react";
import { FilterToggle, FILTER_MENU_ROW } from "@/components/ui/filter-bar";
import { FilterMultiSelect } from "@/components/ui/filter-multi-select";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogDescription,
	DialogFooter,
	DialogClose,
} from "@/components/ui/dialog";
import { useUserStore } from "@/lib/stores/useUserStore";
import { getSeason } from "@/lib/cfg/seasons";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";
import type { InventoryCounts, InventoryTile } from "./inventory-model";
import { clearInventory, removeStack, undoRemoval, type Removal } from "./inventory-removal";

export function useInventoryTools(tiles: InventoryTile[], forgetRows: (id?: string) => void) {
	const mode = useUserStore((s) => s.gameMode);
	const season = useUserStore((s) => s.selectedSeasonId);
	const scope = useProfileStorageScope(mode);
	const counts = useUserStore((s) => s.itemCounts);
	const [removing, setRemoving] = useState(false);
	const [history, setHistory] = useState<Removal[]>([]);
	const [confirmation, setConfirmation] = useState<InventoryCounts | null>(null);
	const latest = history.at(-1);
	const last = latest?.after === counts ? latest : undefined;
	const [notice, setNotice] = useState<Removal>();
	const entries = Object.values(counts);
	const total = entries.reduce((sum, c) => sum + Math.max(0, c.have) + Math.max(0, c.haveFir), 0);
	const hasDebt = entries.some((c) => c.have < 0 || c.haveFir < 0);
	const record = (change: Removal | undefined, id?: string) => {
		if (!change) return;
		setHistory([...(last ? history.slice(-19) : []), change]);
		setNotice(change);
		forgetRows(id);
		if (!id || !Object.values(change.after).some((c) => c.have > 0 || c.haveFir > 0)) setRemoving(false);
	};
	const remove = (tile: InventoryTile) => record(removeStack(scope, counts, tile), tile.row.id);
	const undo = () => {
		if (!last) return;
		undoRemoval(last);
		setHistory(history.slice(0, -1));
		setNotice(undefined);
	};
	useEffect(() => {
		if (!notice) return;
		const timer = window.setTimeout(() => setNotice(undefined), 8000);
		return () => window.clearTimeout(timer);
	}, [notice]);

	const onKey = useEffectEvent((event: KeyboardEvent) => {
		if (!["Delete", "Escape", "z", "Z"].includes(event.key)) return;
		if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey) return;
		if (
			Array.from(
				document.querySelectorAll<HTMLElement>(
					'[role="dialog"],[role="alertdialog"],[role="menu"],[aria-label="Inventory settings"][aria-expanded="true"]',
				),
			).some((element) => element.checkVisibility({ visibilityProperty: true }))
		)
			return;
		if (event.key === "Escape" && removing) {
			setRemoving(false);
			return;
		}
		if (
			event.target instanceof Element &&
			event.target.closest(
				'input:not([type=radio]):not([type=checkbox]),textarea,select,[contenteditable],[role="textbox"]',
			)
		)
			return;
		if (event.ctrlKey || event.metaKey) {
			if (event.key.toLowerCase() === "z" && last) {
				event.preventDefault();
				undo();
			}
			return;
		}
		if (event.key !== "Delete") return;
		const target =
			document.querySelector<HTMLElement>("[data-inventory-stack]:hover") ??
			document.querySelector<HTMLElement>("[data-inventory-stack]:focus-visible");
		const tile = tiles.find((t) => t.key === target?.dataset.inventoryStack);
		if (tile) {
			event.preventDefault();
			remove(tile);
		}
	});
	useEffect(() => {
		const handle = (event: KeyboardEvent) => onKey(event);
		window.addEventListener("keydown", handle);
		return () => window.removeEventListener("keydown", handle);
	}, []);
	const profile = mode === "KORD" ? getSeason(season).name : mode;
	const controls = (
		<>
			{removing ? (
				<FilterToggle checked onCheckedChange={setRemoving} className="ml-auto border-danger bg-danger/10 text-danger">
					<X size={15} />
					Done removing
				</FilterToggle>
			) : (
				<FilterMultiSelect
					label="Inventory tools"
					className="ml-auto"
					summary={
						<>
							<Wrench size={14} />
							Tools
						</>
					}
					contentClassName="w-60 p-2"
				>
					<DropdownMenuItem className={FILTER_MENU_ROW + " p-2"} disabled={!total} onSelect={() => setRemoving(true)}>
						<Trash2 size={15} />
						Remove items
					</DropdownMenuItem>
					<DropdownMenuItem className={FILTER_MENU_ROW + " p-2"} disabled={!last} onSelect={undo}>
						<Undo2 size={15} />
						Undo removal <kbd className="ml-auto hidden text-muted-foreground [@media(hover:hover)]:block">Ctrl+Z</kbd>
					</DropdownMenuItem>
					<DropdownMenuItem
						className={FILTER_MENU_ROW + " p-2 text-danger"}
						disabled={!total && !hasDebt}
						onSelect={() => setConfirmation(counts)}
					>
						<ListX size={15} />
						Clear inventory
					</DropdownMenuItem>
					<p className="mt-1 hidden border-t border-border-color px-2 pt-2 text-xs text-muted-foreground [@media(hover:hover)]:block">
						Hover a stack and press <kbd className="font-semibold">Delete</kbd> to remove it.
					</p>
				</FilterMultiSelect>
			)}
			<Dialog
				open={confirmation === counts}
				onOpenChange={(open) => {
					if (!open) setConfirmation(null);
				}}
			>
				<DialogContent className="max-w-md p-6">
					<DialogTitle>Clear {profile} inventory?</DialogTitle>
					<DialogDescription className="my-4">
						Remove all {total.toLocaleString("en-US")} {total === 1 ? "item" : "items"} from {profile}, including
						anything hidden by filters or search? {hasDebt && "This also clears negative balances. "}Other profiles and
						quest and hideout progress will stay unchanged.
					</DialogDescription>
					<DialogFooter>
						<DialogClose className="rounded border border-border-color px-4 py-2 text-sm">Cancel</DialogClose>
						<button
							type="button"
							className="rounded bg-danger px-4 py-2 text-sm font-semibold text-inverse"
							onClick={() => {
								if (confirmation) record(clearInventory(scope, confirmation));
								setConfirmation(null);
							}}
						>
							Clear inventory
						</button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{last && notice === last && (
				<div
					role="status"
					className="fixed bottom-6 left-1/2 z-40 flex w-max max-w-[94vw] -translate-x-1/2 items-center gap-3 rounded-md border border-border-color bg-card px-4 py-2 text-sm whitespace-nowrap shadow-xl"
				>
					<span className="truncate">{last.message}</span>
					<button type="button" className="flex items-center gap-1 font-semibold text-brand" onClick={undo}>
						<Undo2 size={15} />
						Undo
					</button>
					<button type="button" aria-label="Dismiss notification" onClick={() => setNotice(undefined)}>
						<X size={15} />
					</button>
				</div>
			)}
		</>
	);
	return { controls, onRemove: removing ? remove : undefined };
}
