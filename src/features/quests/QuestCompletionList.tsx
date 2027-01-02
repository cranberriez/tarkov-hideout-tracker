import { CheckCircle2, ChevronDown, Circle } from "lucide-react";
import type { ReactNode } from "react";
import type { completionMembers } from "@/lib/quests/quest-trader-completion-gates";

export function QuestCompletionList({
	members,
	children,
}: {
	members: ReturnType<typeof completionMembers>;
	children: ReactNode;
}) {
	if (!members.length) return <>{children}</>;
	return (
		<details className="group/pool min-w-0">
			<summary className="flex cursor-pointer list-none items-center gap-2 rounded hover:bg-highlight/5 focus-visible:outline-brand">
				{children}
				<ChevronDown size={14} className="shrink-0 text-muted-foreground group-open/pool:rotate-180" />
			</summary>
			<ul className="mt-2 max-h-56 space-y-1.5 overflow-auto border-l border-highlight/15 pl-3 text-xs">
				{members.map((member) => (
					<li key={member.id} className="flex items-start gap-2 wrap-anywhere">
						{member.done ? (
							<CheckCircle2 size={14} aria-label="Completed" className="mt-px shrink-0 text-success" />
						) : (
							<Circle size={14} aria-label="Incomplete" className="mt-px shrink-0 text-subtle-foreground" />
						)}
						<span className={member.done ? "text-success" : "text-foreground"}>{member.name}</span>
					</li>
				))}
			</ul>
		</details>
	);
}
