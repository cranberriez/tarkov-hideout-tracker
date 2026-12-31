import { QuestSelectionPrompt } from "@/features/quests/workspace/QuestSelectionPrompt";
import { modeCanonical, readRouteGameMode, type ModeRouteParams } from "@/server/route-game-mode";

export async function generateMetadata({ params }: { params: ModeRouteParams }) {
	const { gameMode } = await readRouteGameMode(params);
	return { title: "Questlines", alternates: modeCanonical(gameMode, "/quests/questlines") };
}
export default function Page() {
	return <QuestSelectionPrompt />;
}
