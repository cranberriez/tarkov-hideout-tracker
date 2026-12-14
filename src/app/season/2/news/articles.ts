import type { NewsStatus } from "@/server/season-news/schemas";
import { SEASONS } from "@/lib/cfg/seasons";
import type { SeasonMedia, SeasonMediaGroup } from "../../components/SeasonMediaGallery";
import { seasonTwoAnnouncement } from "../announcement";
import { PREVIEW_POSTS } from "../preview-gallery";
import { END_OF_LINE_ALBUM_IMAGES } from "./end-of-line-albums";

export type SeasonNewsArticle = {
	id: string;
	date: string;
	endOfTheLine?: boolean;
	title: string;
	sources: { label: string; href: string }[];
	summary?: string;
	quote?: string;
	media?: SeasonMedia[];
	albums?: SeasonMediaGroup[];
	/** Set on stored entries that are not published yet (shown on a local development server only). */
	preview?: boolean;
	/** Set on stored entries only; static entries have none. */
	status?: NewsStatus;
};

const nikita = (id: string, label = "Nikita on X") => ({ label, href: `https://x.com/nikgeneburn/status/${id}` });
const tarkov = (id: string) => ({ label: "Tarkov on X", href: `https://x.com/tarkov/status/${id}` });
const telegram = (id: string, label: string) => ({ label, href: `https://t.me/escapefromtarkovEN/${id}` });
const image = (src: string, label: string): SeasonMedia => ({
	kind: "image",
	src,
	thumbnail: src.replace(/name=(large|orig)$/, "name=small"),
	label,
});
const photos = (label: string, ...ids: string[]) =>
	ids.map((id, index) =>
		image(
			`https://pbs.twimg.com/media/${id}?format=jpg&name=large`,
			ids.length === 1 ? label : `${label} ${index + 1}`,
		),
	);
const headerPreviews = (source: string) =>
	PREVIEW_POSTS.find((post) => post.source === source)?.images.map(({ url, title }, index) =>
		image(url, title ?? `Preview ${index + 1}`),
	) ?? [];
const clip = (label: string, href: string, thumbnail: string): SeasonMedia => ({ kind: "video", href, thumbnail, label });
const endOfLineAlbums = END_OF_LINE_ALBUM_IMAGES.map(({ post, urls }, index) => {
	const album = index + 1;
	return {
		...telegram(post, `Album ${album}`),
		media: urls.map((url, photo) => image(url, `End of the Line album ${album}, screenshot ${photo + 1}`)),
	};
});
const announcementSource = { label: "Tarkov on X", href: seasonTwoAnnouncement.url };

export const SEASON_TWO_NEWS: SeasonNewsArticle[] = [
	{
		id: "untar-preview-dec-2",
		date: "2026-12-02",
		title: "#untarcontrol",
		sources: [nikita("2128142641980178730")],
		media: [
			clip(
				"UNTAR Control teaser",
				"https://video.twimg.com/amplify_video/2128142591447236609/vid/avc1/1280x720/M_2NXVzSTEX1pcVE.mp4?tag=29",
				"https://pbs.twimg.com/amplify_video_thumb/2128142591447236609/img/3-3nrsLEQVOjZiac.jpg",
			),
		],
	},
	{
		id: "untar-banner-dec-1",
		date: "2026-12-01",
		title: "#untarcontrol",
		sources: [nikita("2127787747394158721")],
		media: photos("In-game Season 2 banner preview", "HYdrrNwWQAAuZvI"),
	},
	{
		id: "untar-device-dec-1",
		date: "2026-12-01",
		title: "#untarcontrol",
		sources: [nikita("2127728467127025837")],
		media: photos("UNTAR Control device preview", "HYc1wAqXwAA0tba"),
	},
	{
		id: "nikita-preview-roundup-nov-30",
		date: "2026-11-30",
		title: "Nikita’s Nov. 28–30 previews",
		sources: [
			nikita("2126936704837689628", "Nov. 28 screenshot on X"),
			nikita("2127026519734202649", "Nov. 29 screenshots on X"),
			nikita("2127330802069561639", "Nov. 30 UNTAR screenshots on X"),
		],
		media: [
			...photos("Nov. 28 gameplay screenshot", "HYRlqOwW0AA56TL"),
			...photos("Nov. 29 weather screenshot", "HYS3ESZWYAAvevf", "HYS3F_5WoAIvtut"),
			...photos("Nov. 30 UNTAR screenshot", "HYXL_u7WAAAOzth", "HYXMByTX0AApkWF"),
		],
	},
	{
		id: "end-of-the-line-nov-28",
		endOfTheLine: true,
		date: "2026-11-28",
		title: "End of the Line: Four new screenshots",
		sources: [nikita("2126656578418065475")],
		media: photos(
			"End of the Line screenshot",
			"HYNmbl2XAAAA2z4",
			"HYNmg-VWUAAfMcE",
			"HYNmlftWoAAWB2a",
			"HYNm0x6XIAABZ_O",
		),
	},
	{
		id: "famas-preview",
		date: "2026-11-27",
		title: "FAMAS preview",
		sources: [nikita("2126317968233808242")],
		media: photos("FAMAS preview", "HYIyzJBWQAAFrID", "HYIy0gDW0AAt0mh", "HYIy2X-WUAAefzs", "HYIy6b9W4AAaceX"),
	},
	{
		id: "launch-window",
		date: "2026-11-26",
		title: "UNTAR Control launch window: Late December",
		sources: [announcementSource],
		quote: seasonTwoAnnouncement.quote,
		media: photos("UNTAR Control announcement artwork", "HYDIWW8WIAA96Qk"),
	},
	{
		id: "battle-pass-switching",
		date: "2026-11-26",
		title: "Free Season 2 Battle Pass and pass switching",
		sources: [announcementSource],
		summary:
			"The UNTAR Control pass is free throughout Season 2. For players with multiple passes, the active pass determines which documentation spawns in raids.",
	},
	{
		id: "pmc-faces",
		date: "2026-11-23",
		title: "Two new PMC faces revealed as Battle Pass rewards",
		sources: [tarkov("2124851012133421183")],
		summary: "Battlestate previewed two PMC appearances, including a face linked to The Chronicles of Ryzhy.",
		media: headerPreviews(tarkov("2124851012133421183").href),
	},
	{
		id: "armored-vehicles",
		date: "2026-11-22",
		title: "Armored vehicles and convoy preview",
		sources: [nikita("2124399234229084550"), nikita("2124405443279847470", "Map changes in all modes")],
		summary: "Nikita shared two convoy images and clarified that the map changes apply to all modes.",
		media: headerPreviews(nikita("2124399234229084550").href),
	},
	{
		id: "developer-shorts",
		date: "2026-11-20",
		title: "UNTAR gear and vehicles in behind-the-scenes shorts",
		sources: [nikita("2123688248513900725", "Short 1"), nikita("2123861004492931454", "Short 2")],
		summary: "Two developer shorts show work on UNTAR gear, vehicles, and other game assets.",
		media: [
			clip(
				"Developer short 1",
				"https://video.twimg.com/amplify_video/2123687847601283072/vid/avc1/720x1280/ihe0WI7BjDlh7sJk.mp4?tag=29",
				"https://pbs.twimg.com/amplify_video_thumb/2123687847601283072/img/xK4bpAqR3GIzlJDG.jpg",
			),
			clip(
				"Developer short 2",
				"https://video.twimg.com/amplify_video/2123860686983815168/vid/avc1/720x1280/hLmRwOx5MxXqVxka.mp4?tag=29",
				"https://pbs.twimg.com/amplify_video_thumb/2123860686983815168/img/56mvVFHqfSd-nR8x.jpg",
			),
		],
	},
	{
		id: "full-modifier-preview",
		date: "2026-11-19",
		title: "Full UNTAR Control modifier preview",
		sources: [tarkov("2123390196154859630")],
		summary:
			"Battlestate published the list of global and personal modifiers and noted that values may change before launch.",
		media: photos("Official Season 2 modifier poster", "HXfKOiUXYAAcSWI"),
	},
	{
		id: "hideout-and-node-3",
		date: "2026-11-18",
		title: "UNTAR Hideout and NODE-3 previews",
		sources: [nikita("2123038600988352640", "Hideout"), nikita("2123024474824147062", "NODE-3")],
		media: [
			...headerPreviews(nikita("2123038600988352640").href),
			...photos("NODE-3 server preview", "HXZ_gD6bMAA5Ni0"),
		],
	},
	{
		id: "lore-teaser",
		date: "2026-11-16",
		title: "UNTAR Control lore teaser",
		sources: [nikita("2122254255239360887")],
		media: [
			...photos("UNTAR Control lore preview 1", "HXPC4HtbwAAvR9g"),
			image("https://pbs.twimg.com/media/HXPC_eRaEAAkENJ?format=png&name=large", "UNTAR Control lore preview 2"),
		],
	},
	{
		id: "nighttime-teaser",
		date: "2026-11-15",
		title: "UNTAR Control nighttime teaser",
		sources: [nikita("2121993247304343683")],
		media: headerPreviews(nikita("2121993247304343683").href),
	},
	{
		id: "weapon-teasers",
		date: "2026-11-13",
		title: "UNTAR Control weapon teasers",
		sources: [nikita("2121257071429795864")],
		media: headerPreviews(nikita("2121257071429795864").href),
	},
	{
		id: "season-reveal",
		date: "2026-11-12",
		title: "UNTAR Control: Season reveal and key art",
		sources: [nikita("2120827293392380282"), telegram("6987", "Official Telegram")],
		summary: "The season follows the UN mission in Tarkov and the decisions that led to the Norvinsk crisis.",
		media: [image(SEASONS[1].bannerUrl, "UNTAR Control key art")],
	},
	{
		id: "emblem-teaser",
		date: "2026-11-11",
		title: "First Season 2 emblem teaser",
		sources: [nikita("2120532097718980632")],
		media: photos("Season 2 emblem teaser", "HW2ksyQa0AASASv"),
	},
	{
		id: "first-modifier-teaser",
		date: "2026-11-10",
		title: "First Season 2 modifier teaser",
		sources: [nikita("2120069264686342351")],
		media: photos("First Season 2 modifier teaser", "HWv_wLGbcAA4VnD"),
	},
	{
		id: "end-of-the-line-nov-1",
		endOfTheLine: true,
		date: "2026-11-01",
		title: "End of the Line: November screenshot set",
		sources: [nikita("2116751159545454943")],
		media: photos(
			"End of the Line screenshot",
			"HWAyDJzWUAAhAvO",
			"HWAyFY2WcAErR3w",
			"HWAyg60WoAAPTev",
			"HWA144jWYAAUWvJ",
		),
	},
	{
		id: "patch-1-4-roadmap",
		endOfTheLine: true,
		date: "2026-08-27",
		title: "Preliminary patch 1.4 roadmap: Season 2, End of the Line, Povodyr, FAMAS and G3",
		sources: [tarkov("2092975595214762079")],
		media: photos("Preliminary 2026 Tarkov roadmap", "HQu-LjdXIAACey4"),
	},
	{
		id: "end-of-the-line-tarkovtv",
		endOfTheLine: true,
		date: "2026-08-21",
		title: "End of the Line: Full raid map with a planned solo introduction",
		sources: [telegram("6790", "Official TarkovTV Q&A")],
	},
	{
		id: "end-of-the-line-wip",
		endOfTheLine: true,
		date: "2026-05-08",
		title: "End of the Line: Work-in-progress teaser and screenshot albums",
		sources: [
			{ ...tarkov("2052797826996859035"), label: "Teaser" },
			...endOfLineAlbums.map(({ href, label }) => ({ href, label: `${label} on Telegram` })),
		],
		albums: endOfLineAlbums,
		media: [
			clip(
				"End of the Line work-in-progress teaser",
				"https://video.twimg.com/amplify_video/2052797594615607300/vid/avc1/1280x720/amVbWI2DfSzhoqk6.mp4?tag=27",
				"https://pbs.twimg.com/amplify_video_thumb/2052797594615607300/img/DHUERSppsSbM4ZbU.jpg",
			),
		],
	},
	{
		id: "end-of-the-line-first-reveal",
		endOfTheLine: true,
		date: "2025-12-27",
		title: "End of the Line: First screenshot reveal",
		sources: [tarkov("2004963544325038102"), telegram("6180", "Full album")],
		media: photos(
			"End of the Line screenshot",
			"G9MPjZNXMAMwjZ6",
			"G9MPjZQXoAAxCRo",
			"G9MPjZPW4AAL-Pb",
			"G9MPjZNXMAAvR7a",
		),
	},
];
