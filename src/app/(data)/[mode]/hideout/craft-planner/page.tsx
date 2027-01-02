import { localPreview } from "@/lib/catalog/preview";
import { readRouteGameMode, type ModeRouteParams } from "@/server/route-game-mode";
import { getProfitPageData } from "@/server/queries/getProfitPageData";
import { HydrationBoundary } from "@tanstack/react-query";
import { CraftPlannerQueryPage } from "@/features/profit-pages/ProfitQueryPage";
import { isCompleteProfitPageData, PAGE_DATA_STALE_TIME, profitPageQueryOptions } from "@/lib/query/page-data";
import { prefetchPageData } from "@/server/queries/prefetchPageData";
import { withPageRepository } from "@/server/queries/currentPageRepository";

export const revalidate = 3600;

export default async function CraftPlannerPage({ params }: { params: ModeRouteParams }) {
	const { dataMode: mode } = await readRouteGameMode(params);
	if (localPreview) return <CraftPlannerQueryPage mode={mode} fallbackData={null} />;
	const options = profitPageQueryOptions(mode);
	const { state, fallbackData } = await prefetchPageData(
		options.queryKey,
		PAGE_DATA_STALE_TIME,
		() => withPageRepository(mode, (repository) => getProfitPageData(mode, repository, { includePrices: false })),
		isCompleteProfitPageData,
	);
	return (
		<HydrationBoundary state={state}>
			<CraftPlannerQueryPage mode={mode} fallbackData={fallbackData} />
		</HydrationBoundary>
	);
}
