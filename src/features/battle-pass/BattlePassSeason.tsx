"use client";
import { createContext, useContext, useMemo, type ReactNode, type CSSProperties } from "react";
import Link from "next/link";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { cn } from "@/lib/utils";
import { resolvePassSeason } from "./lib/battle-pass-page-link";
import { FIRST_SEASON_ID, getSeason, SEASONS, type SeasonId } from "@/lib/cfg/seasons";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { getBattlePassData, type BattlePassData } from "@/lib/battle-pass-seasons";
import { useStoredProfitValue } from "@/features/profit-pages/useStoredProfitValue";
import { parseProgress, type Progress } from "./lib/battle-pass-model";
const BattlePassSeasonContext = createContext<BattlePassData | null>(null);
type BattlePassSave = {
	stored: Progress;
	/** The unparsed save, for fields `Progress` does not carry. */
	raw: string | null;
	write: ReturnType<typeof useStoredProfitValue>[1];
};
const BattlePassSaveContext = createContext<BattlePassSave | null>(null);
export function useBattlePassData() {
	return useContext(BattlePassSeasonContext) ?? getBattlePassData("season-1");
}
/** The season save, read and parsed once by the provider. */
export function useBattlePassSave() {
	const save = useContext(BattlePassSaveContext);
	if (!save) throw new Error("useBattlePassSave must be used inside BattlePassSeason");
	return save;
}
export function BattlePassSeason({ seasonId, children }: { seasonId?: SeasonId; children: ReactNode }) {
	const hydrated = useUserStoreHydrated();
	const current = useCurrentSeason();
	const [preferred, remember] = useStoredProfitValue("tarkov-battle-pass-selected-season-v1");
	const resolved = resolvePassSeason(seasonId, preferred, current?.id ?? FIRST_SEASON_ID);
	const data = getBattlePassData(resolved);
	if (!seasonId && !hydrated)
		return (
			<p role="status" className="container mx-auto p-6">
				Loading Battle Pass...
			</p>
		);
	return (
		<main className="container mx-auto space-y-4 px-4 pt-4 sm:px-6">
			<nav aria-label="Battle Pass season" className="flex items-center justify-end gap-3">
				<span className="hidden text-sm font-medium text-muted-foreground sm:inline">Battle Pass season</span>
				<div className="inline-flex whitespace-nowrap rounded-lg bg-card p-1">
					{SEASONS.map((entry, index) => (
						<Link
							key={entry.id}
							href={`/battle-pass?season=${entry.id}`}
							aria-current={entry.id === resolved ? "page" : undefined}
							onNavigate={() => remember(() => entry.id)}
							className={cn(
								"rounded-md px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
								entry.id !== resolved
									? "text-muted-foreground hover:text-foreground"
									: entry.id === "season-1"
										? "bg-kord text-kord-surface"
										: "bg-untar text-untar-surface",
							)}
						>
							S{index + 1} {entry.name}
						</Link>
					))}
				</div>
			</nav>
			{data.placeholder ? (
				<section className="space-y-3 rounded-lg bg-untar-surface p-6 text-untar-ink">
					<h1 className="text-2xl font-bold">{getSeason(resolved).title} Battle Pass</h1>
					<p>{data.notice}</p>
				</section>
			) : (
				<PassPlanner key={resolved} data={data}>
					{children}
				</PassPlanner>
			)}
		</main>
	);
}

function PassPlanner({ data, children }: { data: BattlePassData; children: ReactNode }) {
	const [raw, write] = useStoredProfitValue(data.storageKey);
	const stored = useMemo(() => parseProgress(raw), [raw]);
	const save = useMemo(() => ({ stored, raw, write }), [stored, raw, write]);
	return (
		<BattlePassSeasonContext value={data}>
			<BattlePassSaveContext value={save}>
				<div style={{ "--season-color": getSeason(data.seasonId).color } as CSSProperties}>{children}</div>
			</BattlePassSaveContext>
		</BattlePassSeasonContext>
	);
}
