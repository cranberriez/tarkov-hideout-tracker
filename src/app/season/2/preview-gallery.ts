type PreviewImage = { url: string; title?: string };

export type PreviewPost = {
	source: string;
	title: string;
	images: [PreviewImage, ...PreviewImage[]];
	context?: { text: string; source: string };
};

const imageUrl = (id: string) => `https://pbs.twimg.com/media/${id}?format=jpg&name=large`;

export const PREVIEW_POSTS: PreviewPost[] = [
	{
		source: "https://x.com/tarkov/status/2124851012133421183",
		title: "Battle Pass PMC faces",
		images: [
			{ url: imageUrl("HXz7ITSXcAAfwr0"), title: "Ryzhy-linked PMC face preview" },
			{ url: imageUrl("HXz7IWUWMAAeaQV"), title: "Eyepatch PMC face preview" },
		],
	},
	{
		source: "https://x.com/nikgeneburn/status/2124399234229084550",
		title: "BTR and convoy",
		images: [{ url: imageUrl("HXthoitWoAA0o20") }, { url: imageUrl("HXthxytXsAE3B_l") }],
		context: { text: "Map changes apply to all modes", source: "https://x.com/nikgeneburn/status/2124405443279847470" },
	},
	{
		source: "https://x.com/nikgeneburn/status/2123038600988352640",
		title: "UNTAR Control preview, Nov 18",
		images: [{ url: imageUrl("HXaMWcwbsAENzGt") }],
	},
	{
		source: "https://x.com/nikgeneburn/status/2122254255239360887",
		title: "UNTAR Control preview, Nov 16",
		images: [{ url: imageUrl("HXPC4HtbwAAvR9g") }, { url: imageUrl("HXPC_eRaEAAkENJ") }],
	},
	{
		source: "https://x.com/nikgeneburn/status/2121993247304343683",
		title: "UNTAR Control preview, Nov 15",
		images: [{ url: imageUrl("HXLVjEkbEAA82YI") }],
	},
	{
		source: "https://x.com/nikgeneburn/status/2121257071429795864",
		title: "UNTAR Control preview, Nov 13",
		images: [{ url: imageUrl("HXA394IakAAmqNT") }, { url: imageUrl("HXA4ACBbMAArDXV") }],
	},
];
