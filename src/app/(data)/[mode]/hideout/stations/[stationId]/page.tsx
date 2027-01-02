import { localPreview } from "@/lib/catalog/preview";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { HydrationBoundary } from "@tanstack/react-query";
import { StationDetailQueryPage } from "@/features/hideout/details/StationDetailQueryPage";
import { STATIC_STATIONS } from "@/lib/data/static-stations";
import { stationPath } from "@/lib/entity-routes";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { stationDetailQueryOptions, isCompleteHideoutPageData, PAGE_DATA_STALE_TIME } from "@/lib/query/page-data";
import { decodeRouteParam } from "@/lib/utils/route-param";
import { modeCanonical, readRouteGameMode } from "@/server/route-game-mode";
import { getHideoutPageData } from "@/server/queries/getHideoutPageData";
import { prefetchPageData } from "@/server/queries/prefetchPageData";
import { withPageRepository } from "@/server/queries/currentPageRepository";

interface StationPageProps {
	params: Promise<{ mode: string; stationId: string }>;
}

export const revalidate = 7200;

/** The static station list is small; stations missing from a mode prerender their 404. */
export function generateStaticParams() {
	return STATIC_STATIONS.map((station) => ({ stationId: station.id }));
}

/** Metadata and the page share one request-scoped Hideout read. */
const loadHideout = cache(async (gameMode: TarkovJsonGameMode, stationId: string) => {
	const load = async () =>
		withPageRepository(gameMode, (repository) =>
			getHideoutPageData(gameMode, repository, { includePrices: false, stationId }),
		);
	return { gameMode, data: await load() };
});

export async function generateMetadata({ params }: StationPageProps): Promise<Metadata> {
	const { gameMode, dataMode } = await readRouteGameMode(params);
	const stationId = decodeRouteParam((await params).stationId);
	if (localPreview) {
		// Seasonal stations can be present in the snapshot but absent from the bundled setup list.
		const name = STATIC_STATIONS.find((station) => station.id === stationId)?.name;
		return { title: name ? `${name} (Hideout)` : "Hideout station", robots: { index: false, follow: true } };
	}
	const station = (await loadHideout(dataMode, stationId)).data.stations?.find((entry) => entry.id === stationId);
	if (!station) return { title: "Hideout station unavailable", robots: { index: false, follow: true } };
	return {
		title: `${station.name} (Hideout)`,
		description: `Escape from Tarkov ${station.name}: requirements for all ${station.levels.length} levels, station dependencies, construction times, and crafts.`,
		alternates: modeCanonical(gameMode, stationPath(station.id)),
	};
}

export default async function StationPage({ params }: StationPageProps) {
	const { dataMode: activeMode } = await readRouteGameMode(params);
	const stationId = decodeRouteParam((await params).stationId);
	if (localPreview) {
		return <StationDetailQueryPage mode={activeMode} stationId={stationId} fallbackData={null} />;
	}
	const { gameMode, data } = await loadHideout(activeMode, stationId);
	// Missing stations 404 only when the station list itself loaded.
	if (data.stations && !data.stations.some((entry) => entry.id === stationId)) notFound();
	const options = stationDetailQueryOptions(gameMode, stationId);
	const { state, fallbackData } = await prefetchPageData(
		options.queryKey,
		PAGE_DATA_STALE_TIME,
		async () => data,
		isCompleteHideoutPageData,
	);

	return (
		<HydrationBoundary state={state}>
			<StationDetailQueryPage mode={gameMode} stationId={stationId} fallbackData={fallbackData} />
		</HydrationBoundary>
	);
}
