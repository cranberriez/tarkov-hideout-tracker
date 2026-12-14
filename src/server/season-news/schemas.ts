import { z } from "zod";

/**
 * Entry schemas for the season news feeds. They mirror the shapes the existing renderers take
 * (`SeasonNewsArticle` in season/2/news/articles.ts and the End of the Line preview group), so a stored
 * body renders through those components unchanged. Bodies hold resolved URLs, never the `nikita()` or
 * `photos()` helpers, and every URL must sit on an allowlisted host.
 */
export const NEWS_FEED_NEWS = "season-2-news";
export const PREVIEW_FEED_PREFIX = "preview:";
export const AGENT_STATUSES = ["draft", "preview"] as const;
export const ALL_STATUSES = ["draft", "preview", "published", "hidden"] as const;
export type NewsStatus = (typeof ALL_STATUSES)[number];

const IMAGE_HOSTS = ["pbs.twimg.com"];
const VIDEO_HOSTS = ["video.twimg.com"];
const SOURCE_HOSTS = ["x.com", "twitter.com", "t.me"];

function hostUrl(hosts: readonly string[], what: string) {
	return z
		.string()
		.max(2048)
		.refine(
			(value) => {
				try {
					const url = new URL(value);
					return url.protocol === "https:" && url.port === "" && !url.username && !url.password && hosts.includes(url.hostname);
				} catch {
					return false;
				}
			},
			{ message: `${what} must be an https URL (default port) on ${hosts.join(", ")}` },
		);
}

export const imageUrl = hostUrl(IMAGE_HOSTS, "image URL");
export const sourceUrl = hostUrl(SOURCE_HOSTS, "source URL");
const videoHref = hostUrl([...SOURCE_HOSTS, ...VIDEO_HOSTS], "video link");

const text = (max: number) => z.string().trim().min(1).max(max);
const credit = z.strictObject({ href: sourceUrl, description: text(500).optional() });

export const seasonMediaSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("image"),
		src: imageUrl,
		thumbnail: imageUrl,
		label: text(200),
		credit: credit.optional(),
	}),
	z.strictObject({ kind: z.literal("video"), href: videoHref, thumbnail: imageUrl, label: text(200) }),
]);

export const seasonNewsBodySchema = z.strictObject({
	title: text(200),
	sources: z.array(z.strictObject({ label: text(100), href: sourceUrl })).min(1).max(10),
	summary: text(2000).optional(),
	quote: text(8000).optional(),
	media: z.array(seasonMediaSchema).max(40).optional(),
	albums: z
		.array(z.strictObject({ label: text(200), media: z.array(seasonMediaSchema).min(1).max(40) }))
		.max(10)
		.optional(),
});
export type SeasonNewsBody = z.infer<typeof seasonNewsBodySchema>;

const dimension = z.number().int().min(1).max(20_000);
const reference = z.strictObject({ url: sourceUrl, publisher: text(100) });

/** One preview group: the shape of an item in `end-of-the-line-page.json`'s `groups`, minus `id` and `date`. */
export const previewGroupBodySchema = z.strictObject({
	title: text(200),
	description: text(1000).optional(),
	source: reference,
	alternateSources: z.array(reference).max(10).optional(),
	images: z
		.array(
			z.strictObject({
				url: imageUrl,
				title: text(200).optional(),
				description: text(500).optional(),
				width: dimension.optional(),
				height: dimension.optional(),
				sourceUrl,
			}),
		)
		.min(1)
		.max(40),
});
export type PreviewGroupBody = z.infer<typeof previewGroupBodySchema>;

export const FEED_PATTERN = /^(season-2-news|preview:[a-z0-9-]+)$/;
export const feedSchema = z.string().regex(FEED_PATTERN, "feed must be season-2-news or preview:<slug>");
export const idSchema = z
	.string()
	.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id must be a lowercase slug with hyphens")
	.max(100);
export const dateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), {
		message: "date must be a real YYYY-MM-DD date",
	});

export function bodySchemaForFeed(feed: string) {
	return feed === NEWS_FEED_NEWS ? seasonNewsBodySchema : previewGroupBodySchema;
}

/** Fields to report from a failed parse: `path: message`, never the submitted values. */
export function describeIssues(error: z.ZodError): { path: string; message: string }[] {
	return error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

export const createEntrySchema = z.strictObject({
	id: idSchema,
	feed: feedSchema,
	date: dateSchema,
	status: z.enum(AGENT_STATUSES).default("draft"),
	endOfTheLine: z.boolean().default(false),
	body: z.unknown(),
});

export const patchEntrySchema = z.strictObject({
	date: dateSchema.optional(),
	status: z.enum(AGENT_STATUSES).optional(),
	endOfTheLine: z.boolean().optional(),
	body: z.unknown().optional(),
});

export const adminStatusSchema = z.strictObject({ status: z.enum(ALL_STATUSES) });
