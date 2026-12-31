"use client";

import { useState } from "react";
import { ModeLink } from "@/components/core/ModeLink";
import { useDemandRequirements } from "@/features/items/demand/useDemandRequirements";
import { getSeason } from "@/lib/cfg/seasons";
import { isDev } from "@/lib/is-dev";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { useSearchManifest } from "@/lib/search/useSearchManifest";
import { profileStorageScope, type ProfileStorageScope } from "@/lib/seasons/profile-scope";
import { useUserStore } from "@/lib/stores/useUserStore";
import { REQUIRED_TARGET, SAMPLE_SIZE, sampleInventory } from "./sample-inventory";

export function InventoryPlayground() {
	const hydrated = useUserStoreHydrated();
	const mode = useUserStore((state) => state.gameMode);
	const season = useUserStore((state) => state.selectedSeasonId);
	if (!isDev || !hydrated || window.location.hostname !== "localhost") return null;
	const scope = profileStorageScope(mode, season);
	return <SampleButton key={scope} scope={scope} label={mode === "KORD" ? getSeason(season).name : mode} />;
}

function SampleButton({ scope, label }: { scope: ProfileStorageScope; label: string }) {
	const { mode, profile, query, kappa } = useDemandRequirements();
	const manifest = useSearchManifest(mode, true);
	const counts = useUserStore((state) => state.itemCounts);
	const [last, setLast] = useState<{ batch: ReturnType<typeof sampleInventory>; after: typeof counts } | null>(null);
	const [message, setMessage] = useState("");
	const error = query.error || manifest.error;

	function apply(undo: boolean) {
		const store = useUserStore.getState();
		if (
			window.location.hostname !== "localhost" ||
			profileStorageScope(store.gameMode, store.selectedSeasonId) !== scope
		)
			return;
		if (undo && last && store.itemCounts === last.after) {
			for (const { itemId, fir } of last.batch) store.addItemCounts(itemId, fir ? 0 : -1, fir ? -1 : 0);
			setLast(null);
			setMessage("Removed the last batch.");
			return;
		}
		if (undo || error || !manifest.data || !query.data) return;
		const batch = sampleInventory(manifest.data.items, query.data, profile, store.itemCounts, kappa);
		if (!batch.length) {
			setMessage("No eligible items found.");
			return;
		}
		for (const { itemId, fir } of batch) store.addItemCounts(itemId, fir ? 0 : 1, fir ? 1 : 0);
		setLast({ batch, after: useUserStore.getState().itemCounts });
		const required = batch.filter((item) => item.required).length;
		setMessage(`Added ${required} needed and ${batch.length - required} random items to ${label}.`);
	}

	return (
		<section className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-5 text-sm">
			<div className="flex-1 min-w-56">
				<h2 className="font-semibold">Sample inventory · {label}</h2>
				<p className="text-muted-foreground">
					Adds up to {REQUIRED_TARGET} needed items and fills the rest with random loot. Changes are saved to your
					active profile.
				</p>
				{message && (
					<p role="status" className="mt-1 text-brand">
						{message}
					</p>
				)}
			</div>
			<ModeLink href="/items/inventory" className="underline">
				View inventory
			</ModeLink>
			{last && counts === last.after && (
				<button type="button" className="underline" onClick={() => apply(true)}>
					Undo last batch
				</button>
			)}
			{error ? (
				<p role="alert" className="text-warning">
					Item data unavailable.{" "}
					<button
						type="button"
						className="underline"
						onClick={() => {
							if (query.error) void query.refetch();
							if (manifest.error) void manifest.retry();
						}}
					>
						Retry
					</button>
				</p>
			) : (
				<button
					type="button"
					disabled={!query.data || !manifest.data}
					className="rounded bg-brand px-4 py-2 font-semibold text-inverse hover:bg-brand-hover disabled:opacity-50"
					onClick={() => apply(false)}
				>
					{query.data && manifest.data ? `Add ${SAMPLE_SIZE} items` : "Loading items…"}
				</button>
			)}
		</section>
	);
}
