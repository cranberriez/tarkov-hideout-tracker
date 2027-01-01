"use client";

import { type ReactNode } from "react";
import type { QuestSummary } from "@/types/quests";
import type { ItemSummary } from "@/types/items";
import { QuestProviders } from "./QuestProviders";
import { QuestWorkspace } from "./workspace/QuestWorkspace";

interface QuestsClientPageProps {
	quests: QuestSummary[];
	notice?: ReactNode;
	itemById?: Readonly<Record<string, ItemSummary>>;
	devQuery: string | null;
	/** The routed detail pane (`/quests` prompt or `/quests/[questId]`). */
	children: ReactNode;
}

export function QuestsClientPage({ notice, children, ...props }: QuestsClientPageProps) {
	return (
		<QuestProviders {...props}>
			{(quests) => (
				<QuestWorkspace quests={quests} notice={notice}>
					{children}
				</QuestWorkspace>
			)}
		</QuestProviders>
	);
}
