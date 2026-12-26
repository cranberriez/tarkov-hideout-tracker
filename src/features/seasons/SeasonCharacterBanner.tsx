"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useStoredProfitValue } from "@/features/profit-pages/useStoredProfitValue";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { useRouter } from "next/navigation";
import { getSeason, SEASONS } from "@/lib/cfg/seasons";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useCurrentSeason } from "./useCurrentSeason";

export function SeasonCharacterBanner() {
	const current = useCurrentSeason();
	const mode = useUserStore((state) => state.gameMode);
	const selectedId = useUserStore((state) => state.selectedSeasonId);
	const exists = useUserStore((state) => !!(current && state.seasonalProfiles[current.id]));
	const [error, setError] = useState<string | null>(null);
	const router = useRouter();
	const hydrated = useUserStoreHydrated();
	const onUntar = mode === "KORD" && selectedId === "season-2";
	const [dismissed, dismiss] = useStoredProfitValue(
		onUntar ? "tarkov-untar-updates-dismissed" : "tarkov-untar-release-dismissed",
	);
	if (!hydrated) return null;
	function activate() {
		if (!current) return;

		try {
			useUserStore.getState().activateSeason(current.id);
			setError(null);
			if (mode === "KORD") router.refresh();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "The new character could not be saved. Please try again.");
		}
	}
	if (current?.id === "season-2") {
		if (dismissed) return null;
		return (
			<aside aria-label="UNTAR Control" className="bg-untar-surface text-untar-ink">
				<div className="container mx-auto flex items-center justify-between gap-3 px-4 py-1 text-sm sm:px-6">
					<div>
						{onUntar ? (
							<p>We are still updating the tracker for UNTAR Control. All Season 2 information is subject to change.</p>
						) : (
							<p>
								{mode === "KORD" && <>You are viewing {getSeason(selectedId).title}. </>}
								UNTAR Control is live.{" "}
								<button
									type="button"
									className="font-semibold underline underline-offset-4 hover:text-untar"
									onClick={activate}
								>
									Switch profile
								</button>
							</p>
						)}
						{error && <p role="alert">{error}</p>}
					</div>
					<button
						type="button"
						aria-label="Dismiss UNTAR Control notice"
						className="shrink-0 rounded p-2 hover:bg-untar-ink/10"
						onClick={() => dismiss(() => "1")}
					>
						<X aria-hidden className="size-4" />
					</button>
				</div>
			</aside>
		);
	}
	const isPast =
		!current ||
		SEASONS.findIndex((season) => season.id === selectedId) < SEASONS.findIndex((season) => season.id === current.id);
	if (mode !== "KORD" || !isPast) return null;
	return (
		<aside aria-label="Past seasonal character" className="border-b border-warning/25 bg-warning/10">
			<div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6">
				<p>
					You are viewing a saved seasonal character: <strong>{getSeason(selectedId).title}</strong>.{" "}
					{current ? "Your progress stays editable and saved separately." : "PvP Season is between seasons."}
				</p>
				{current && (
					<button
						type="button"
						className="rounded border border-warning/35 px-3 py-1.5 font-semibold text-warning hover:bg-warning/10"
						onClick={activate}
					>
						{exists ? "Switch to" : "Activate"} {current.name}
					</button>
				)}
				{error && (
					<p role="alert" className="w-full text-danger">
						{error}
					</p>
				)}
			</div>
		</aside>
	);
}
