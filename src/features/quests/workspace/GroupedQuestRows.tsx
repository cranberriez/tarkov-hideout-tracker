import type { QuestListPreferences } from "@/lib/stores/useAppPreferencesStore";
import { Fragment, useState } from "react";
import { QuestRowMap } from "./QuestRowMap";
import type { QuestListEntry, QuestListModel } from "./quest-list-model";
import { QuestGroupHeader } from "./QuestGroupHeader";
import { QuestListItem } from "./QuestListItem";

export function GroupedQuestRows({
	model,
	density,
	groupedTrader,
	groupedLoyalty,
	collapsedGroupIds,
	onToggleGroup,
	selectedQuestId,
	highlightedQuestId,
}: {
	model: QuestListModel;
	density: QuestListPreferences["density"];
	groupedTrader: boolean;
	groupedLoyalty: boolean;
	collapsedGroupIds: ReadonlySet<string>;
	onToggleGroup: (groupId: string) => void;
	selectedQuestId: string | null;
	highlightedQuestId: string | null;
}) {
	const [preview, setPreview] = useState<string | null>(null);
	const renderEntries = (entries: QuestListEntry[], group = ""): React.ReactNode =>
		entries.map((entry) => {
			if (entry.kind === "quest") {
				const rowKey = group + ":" + entry.questId;
				const open = preview === rowKey;
				return (
					<Fragment key={entry.questId}>
						<QuestListItem
							compact={density !== "expanded"}
							singleLine={density === "compact"}
							groupedTrader={groupedTrader}
							groupedLoyalty={groupedLoyalty}
							mapOpen={open}
							mapRowKey={rowKey}
							onToggleMap={setPreview}
							questId={entry.questId}
							selected={selectedQuestId === entry.questId}
							highlighted={highlightedQuestId === entry.questId}
						/>
						{open && <QuestRowMap questId={entry.questId} onClose={() => setPreview(null)} />}
					</Fragment>
				);
			}
			if (entry.kind === "group" || entry.kind === "essential-category") {
				const essential = entry.kind === "essential-category";
				const collapsed = collapsedGroupIds.has(entry.id);
				return (
					<section key={entry.id} className={!essential && entry.progress ? "mt-2 first:mt-0" : undefined}>
						<QuestGroupHeader
							progress={essential ? undefined : entry.progress}
							essential={essential}
							label={essential ? "Essential" : entry.label}
							count={entry.count}
							collapsed={collapsed}
							image={essential ? undefined : entry.image}
							nested={essential || entry.nested}
							loyaltyLevel={essential ? undefined : entry.loyaltyLevel}
							onClick={() => onToggleGroup(entry.id)}
						/>
						{!collapsed && renderEntries(entry.entries, group + "/" + entry.id)}
					</section>
				);
			}
			const condensed = collapsedGroupIds.has(entry.id);
			const questIds = condensed ? entry.activeQuestIds : entry.questIds;
			return (
				<section key={entry.id}>
					<QuestGroupHeader
						series
						label={entry.title}
						count={entry.questIds.length}
						collapsed={condensed}
						onClick={() => onToggleGroup(entry.id)}
					/>
					{renderEntries(
						questIds.map((questId) => ({ kind: "quest", questId })),
						group + "/" + entry.id,
					)}
				</section>
			);
		});
	return renderEntries(model.entries);
}
