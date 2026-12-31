import { Check, KeyRound } from "lucide-react";
import { GuideCheck } from "./QuestGuide";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

/** Direct map selection is distinct from being able to transit into a map. */
export function QuestMapAccess({ scope, includeEndOfLine }: { scope: string; includeEndOfLine: boolean }) {
	const { quests, statusByQuestId } = useQuestWorkspace();
	const invitation = quests.find((q) => q.normalizedName === "the-guiding-hand-invitation");
	const maps = [
		{ name: "Icebreaker", key: "icebreaker", questId: "69c2a2d004de49c8f0055a3d", unlock: "Hangover" },
		...(includeEndOfLine
			? [{ name: "End of the Line", key: "end-of-the-line", questId: invitation?.id, unlock: "Invitation" }]
			: []),
	];
	return (
		<div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs">
			<span
				className="flex items-center gap-2 font-medium text-foreground"
				title="Maps you can select directly without a transit"
			>
				<KeyRound size={14} className="text-brand" /> Direct map access
			</span>
			{maps.map(({ name, key, questId, unlock }) =>
				questId && statusByQuestId.get(questId)?.status === "completed" ? (
					<span key={key} className="flex items-center gap-1.5 text-brand" title={"Unlocked by completing " + unlock}>
						<Check size={15} /> {name}
					</span>
				) : (
					<div
						key={key}
						title={"Mark direct access after completing " + unlock + ". This device only. Quest progress is unchanged."}
					>
						<GuideCheck storageKey={"tarkov-guide-v1:" + scope + ":direct-access:" + key} label={name} showLabel />
					</div>
				),
			)}
		</div>
	);
}
