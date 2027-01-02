import { buildSearchManifest } from "../../src/lib/search/build-manifest";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import type { Snapshot } from "./model";

export function summary(results: ReturnType<typeof report>[]) {
	const kb = (bytes: number) => Math.round(bytes / 1000);
	const lines = [
		"# Local catalog measurements",
		"",
		"Sizes in decimal KB. Gzip uses the Node default and Brotli uses quality 5. Parse time is the median of five JSON.parse calls in Node, excluding file I/O.",
		"",
		"| Mode | Version | Raw | Gzip | Brotli | Parse ms |",
		"| --- | ---: | ---: | ---: | ---: | ---: |",
		...results.map((r) =>
			[r.mode, r.version, kb(r.total.bytes), kb(r.total.gzip), kb(r.total.brotli), r.parseMedianMs].join(" | "),
		),
		"",
		"## Transfer comparisons",
		"",
		"Each column is compressed independently with Brotli. Static excludes the entire market section. The last column keeps current prices and offers.",
		"",
		"| Mode | Static | Market | Analysis alone | Full file without analysis rows |",
		"| --- | ---: | ---: | ---: | ---: |",
		...results.map((r) =>
			[
				r.mode,
				kb(r.staticOnly.brotli),
				kb(r.marketOnly.brotli),
				kb(r.sections.analytics.brotli),
				kb(r.withoutAnalytics.brotli),
			].join(" | "),
		),
		"",
		"## Record counts",
		"",
		"| Mode | Items | Stations | Traders | Quests | Crafts | Barters | Prices | Items with offers | Analysis rows |",
		"| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
		...results.map((r) =>
			[
				r.mode,
				r.counts.items,
				r.counts.stations,
				r.counts.traders,
				r.counts.quests,
				r.counts.crafts,
				r.counts.barters,
				r.counts.prices,
				r.counts.offers,
				r.counts.analytics,
			].join(" | "),
		),
		"",
		...results.map(
			(r) =>
				`- ${r.mode} rebuilt search for ${r.search.items} items and ${r.search.quests} quests. ${r.missing.questOnlyInputs.length} quest-only IDs are outside the ordinary item dictionary. Flea analysis is ${r.fleaEnabled ? "included" : "disabled"}.`,
		),
		"",
		"The accompanying report.json lists exact byte counts, timestamps and unresolved IDs. Images and historical price series are excluded.",
	];
	return (
		lines.map((line) => (line.includes(" | ") && !line.startsWith("|") ? "| " + line + " |" : line)).join("\n") + "\n"
	);
}

function size(text: string) {
	return {
		bytes: Buffer.byteLength(text),
		gzip: gzipSync(text).length,
		brotli: brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length,
	};
}
export function report(json: string) {
	const timings = [];
	for (let i = 0; i < 5; i++) {
		const start = performance.now();
		JSON.parse(json);
		timings.push(performance.now() - start);
	}
	const { market, ...catalog } = JSON.parse(json) as Snapshot;
	const { mode, version, items, stations, quests, traders, crafts, barters, missing } = catalog;
	const { prices, offers, analytics } = market;
	const search = buildSearchManifest(mode, items, quests, traders);
	const sections = { items, stations, quests, traders, crafts, barters, prices, offers, analytics };
	return {
		mode,
		version,
		search: { items: search.items.length, quests: search.quests.length },
		total: size(json),
		parseMedianMs: Math.round(timings.sort((a, b) => a - b)[2] * 10) / 10,
		staticOnly: size(JSON.stringify(catalog)),
		marketOnly: size(JSON.stringify(market)),
		withoutAnalytics: size(JSON.stringify({ ...catalog, market: { ...market, analytics: [] } })),
		counts: Object.fromEntries(Object.entries(sections).map(([name, rows]) => [name, Object.keys(rows).length])),
		sections: Object.fromEntries(Object.entries(sections).map(([name, rows]) => [name, size(JSON.stringify(rows))])),
		missing,
		fleaEnabled: market.fleaEnabled,
		pricesUpdatedAt: market.pricesUpdatedAt,
		latestRun: market.latestRun,
	};
}
