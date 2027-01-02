"use client";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Database } from "lucide-react";
import { getGameModeForDataMode, TARKOV_JSON_GAME_MODES } from "../game-mode";
import { catalogOptions } from "./local";

export default function CatalogStatus() {
	const client = useQueryClient();
	const states = useQueries({
		queries: TARKOV_JSON_GAME_MODES.map((mode) => ({ ...catalogOptions(mode), enabled: false })),
	});
	const ready = states.filter((q) => q.data).length;
	const label = states.some((q) => q.isError)
		? "Error"
		: states.some((q) => q.isFetching)
			? "Loading"
			: ready + " / " + states.length;
	return (
		<details className="fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card text-sm text-foreground shadow-xl">
			<summary className="flex cursor-pointer items-center gap-2 px-4 py-2 font-semibold">
				<Database size={15} className="text-brand" />
				Local catalogs{" "}
				<span aria-live="polite" className="ml-auto text-muted-foreground">
					{label}
				</span>
			</summary>
			<div className="w-80 max-w-full border-t border-border p-4">
				{states.map(({ data, isFetching, error, refetch }, i) => {
					const mode = TARKOV_JSON_GAME_MODES[i];
					return (
						<div key={mode} className="mb-3">
							<div className="flex items-center justify-between gap-3">
								<strong>{getGameModeForDataMode(mode).slug.toUpperCase()}</strong>
								{data ? (
									<span className="text-brand">
										Ready · v{data.version} · {data.loadMs} ms
									</span>
								) : (
									<button
										type="button"
										className="font-semibold text-brand"
										disabled={isFetching}
										onClick={async () => {
											const retry = await refetch();
											if (error && retry.isSuccess)
												await client.refetchQueries({
													queryKey: ["game-data", mode],
													type: "active",
													predicate: (q) => q.state.status === "error",
												});
										}}
									>
										{isFetching ? "Loading…" : error ? "Retry" : "Load"}
									</button>
								)}
							</div>
							{error && (
								<p role="alert" className="text-xs text-danger">
									{error.message}
								</p>
							)}
							{data && (
								<p className="mt-1 text-xs text-muted-foreground">
									{data.counts.items} items · {data.counts.quests} quests · {data.counts.recipes} recipes
								</p>
							)}
						</div>
					);
				})}
				<p className="text-xs text-muted-foreground">
					Preview covers search, inventory, item details and market data. Other pages may still use the server.
				</p>
				<button
					type="button"
					className="mt-3 text-brand"
					onClick={() => {
						const url = new URL(location.href);
						url.searchParams.set("catalog", "local");
						location.assign(url);
					}}
				>
					Reload snapshots
				</button>
				<button
					type="button"
					className="ml-4"
					onClick={() => {
						const url = new URL(location.href);
						url.searchParams.delete("catalog");
						location.assign(url);
					}}
				>
					Exit preview
				</button>
			</div>
		</details>
	);
}
