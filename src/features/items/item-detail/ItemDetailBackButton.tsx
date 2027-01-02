import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import type { ItemDetailEntry } from "./item-detail-navigation";
import { itemImageUrl } from "@/lib/utils/item-images";

/** Height the Back button takes from the dialog panel (full width on mobile, floating on desktop). */
export const BACK_PANEL_HEIGHT_CLASS = "max-lg:min-h-[calc(100dvh-3rem)] lg:max-h-[calc(92dvh-3rem)]";
export const PANEL_HEIGHT_CLASS = "max-lg:min-h-dvh lg:max-h-[92dvh]";

/** Returns to the previous dialog view: an item, or a recipe breakdown (shown by its output). */
export function ItemDetailBackButton({
	previousEntry,
	onBack,
}: {
	previousEntry: ItemDetailEntry;
	onBack: () => void;
}) {
	const item = previousEntry.kind === "item" ? previousEntry.item : previousEntry.recipe.outputItem;
	return (
		<button
			type="button"
			onClick={onBack}
			className="flex h-12 w-full items-center gap-2 border-b border-border-color bg-background px-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70 lg:absolute lg:bottom-full lg:left-0 lg:mb-2 lg:h-10 lg:w-auto lg:rounded-md lg:border-0 lg:shadow-2xl"
			aria-label={previousEntry.kind === "item" ? "Back to previous item" : "Back to recipe breakdown"}
		>
			<ArrowLeft size={16} aria-hidden="true" />
			<Image src={itemImageUrl(item)} alt="" width={28} height={28} unoptimized className="h-7 w-7 object-contain" />
			<span>Back</span>
		</button>
	);
}
