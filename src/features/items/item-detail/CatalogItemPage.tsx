"use client";
import { useQuery } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { DataLoadError, DataQueryRetryProvider } from "@/components/core/DataLoadError";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { catalogOptions } from "@/lib/catalog/local";
import { ItemDetailsPage } from "./ItemDetailsPage";

export function CatalogItemPage({ mode, itemId }: { mode: TarkovJsonGameMode; itemId: string }) {
	const query = useQuery({ ...catalogOptions(mode), select: (catalog) => catalog.item(itemId) });
	if (query.isPending)
		return (
			<main role="status" className="container mx-auto px-6 py-8">
				Loading item…
			</main>
		);
	if (query.isError)
		return (
			<main className="container mx-auto px-6 py-8">
				<DataQueryRetryProvider retry={() => void query.refetch()}>
					<DataLoadError title="Item data is unavailable" messages={[query.error.message]} />
				</DataQueryRetryProvider>
			</main>
		);
	if (!query.data) notFound();
	return <ItemDetailsPage mode={mode} item={query.data} />;
}
