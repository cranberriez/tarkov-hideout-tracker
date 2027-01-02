import type { NextConfig } from "next";

/**
 * Link-preview crawlers (anchored, case-sensitive; non-capturing so no params are created).
 * Search-engine bots are deliberately absent: they index the static canonical page.
 */
const SEASON_PREVIEW_BOTS =
	".*(?:Discordbot|redditbot|Twitterbot|facebookexternalhit|Slackbot|Slack-ImgProxy|TelegramBot|WhatsApp|LinkedInBot|Embedly|Iframely|SkypeUriPreview|vkShare|Mastodon|Bluesky|Pinterestbot).*";

const SEASON_PREVIEWS_DISABLED = process.env.SEASON_PREVIEWS_DISABLED === "true";

// Vercel calls the dedicated dev project's default deployment "production".
// Never opt the main site's production deployment in.
const r2Preview =
	(process.env.VERCEL_ENV === "preview" ||
		(process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_NAME === "tht-development")) &&
	process.env.VERCEL_GIT_COMMIT_REF === "development" &&
	process.env.NEXT_PUBLIC_CATALOG_SOURCE === "r2";
if (r2Preview) {
	const origin = process.env.NEXT_PUBLIC_CATALOG_ORIGIN?.trim().replace(/\/+$/, "");
	if (!origin || !origin.startsWith("https://") || new URL(origin).origin !== origin)
		throw new Error("Set NEXT_PUBLIC_CATALOG_ORIGIN to the HTTPS catalog origin for R2 previews");
}

const nextConfig: NextConfig = {
	env: { CATALOG_R2_PREVIEW: String(r2Preview) },
	images: {
		// 31 days to limit image optimization transformations
		minimumCacheTTL: 2678400,
		remotePatterns: [
			{
				protocol: "https",
				hostname: "assets.tarkov.dev",
			},
			{
				protocol: "https",
				hostname: "game-cdn.tarkov.dev",
			},
		],
	},
	allowedDevOrigins: ["192.168.2.13"],
	async headers() {
		return [
			{
				source: "/images/generated-artwork/:path*",
				headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
			},
		];
	},
	// Season preview images read the bundled modifier icons from disk.
	outputFileTracingIncludes: {
		"/og/**": ["./public/images/season-*/modifiers/*.webp"],
	},
	async redirects() {
		return [
			{ source: "/:season(kord|untar)/inventory", destination: "/untar/items/inventory", permanent: false },
			{ source: "/kord/:path*", destination: "/untar/:path*", permanent: false },
			{ source: "/seasons", destination: "/season", permanent: true },
			{ source: "/preview/end-of-the-line", destination: "/season/2", permanent: false },
			{ source: "/season/preview/end-of-the-line", destination: "/season/2", permanent: false },
			{ source: "/season/2/news", destination: "/season/2", permanent: false },
			{ source: "/season-:number(1|2)", destination: "/season/:number", permanent: true },
		];
	},
	async rewrites() {
		return {
			// Before static pages, or the prerendered season page would always win.
			// SEASON_PREVIEWS_DISABLED=true skips this; see SEASON_PREVIEWS_ENABLED in share-preview.ts.
			beforeFiles: SEASON_PREVIEWS_DISABLED ? [] : [
				{
					// Link-preview crawlers opening a season build link get tiny per-build preview HTML
					// (src/app/og-share); people and search engines never match and get the static page.
					source: "/season/:number(\\d+)",
					destination: "/og-share/season-:number",
					has: [
						{ type: "query", key: "b" },
						{ type: "header", key: "user-agent", value: SEASON_PREVIEW_BOTS },
					],
				},
			],
			afterFiles: [
				{
					// Same-origin item art, so the screenshot uploader can compare icon pixels on a canvas.
					source: "/item-assets/:path*",
					destination: "https://assets.tarkov.dev/:path*",
				},
			],
			fallback: [],
		};
	},
};

export default nextConfig;
