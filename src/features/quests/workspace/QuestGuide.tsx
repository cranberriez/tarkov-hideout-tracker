import { useUserStore } from "@/lib/stores/useUserStore";
import { ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { orderedSteps, stepSource, type ReferenceLine } from "./quest-supplements";

// Independent browser notes. Never write a guessed ID into a character's quest state.
export function GuideCheck({
	storageKey,
	label,
	review = false,
	showLabel = false,
}: {
	storageKey: string;
	label: string;
	review?: boolean;
	showLabel?: boolean;
}) {
	const [checked, setChecked] = useState(() => {
		try {
			return localStorage.getItem(storageKey) === "1";
		} catch {
			return false;
		}
	});
	const [failed, setFailed] = useState(false);
	if (review && !checked && !failed) return null;
	return (
		<label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
			<input
				type="checkbox"
				className="size-4 cursor-pointer accent-brand [color-scheme:dark]"
				checked={checked}
				aria-label={showLabel ? label : review ? "Dismiss guide check for " + label : "Guide check for " + label}
				onChange={(event) => {
					const next = event.currentTarget.checked;
					try {
						if (next) localStorage.setItem(storageKey, "1");
						else localStorage.removeItem(storageKey);
						setFailed(false);
					} catch {
						setFailed(true);
					}
					setChecked(next);
				}}
			/>
			{showLabel && label}
			{review && <span className="text-warning">Checked in guide · {label} · Review progress</span>}
			{failed && (
				<span role="alert" className="text-warning">
					Check could not be saved.
				</span>
			)}
		</label>
	);
}

export function QuestGuide({
	line,
	scope,
	quests,
	matches,
	query,
	renderRow,
}: {
	line: ReferenceLine;
	scope: string | null;
	quests: QuestWorkspaceQuest[];
	matches: QuestWorkspaceQuest[];
	query: string;
	renderRow: (quest: QuestWorkspaceQuest) => ReactNode;
}) {
	const completed = useUserStore((state) => state.completedQuests);
	const { steps, extra } = orderedSteps(line, quests);
	const visible = steps.filter(({ step, quest }) =>
		quest
			? matches.includes(quest)
			: [line.title, step.name, step.location, step.description, ...(step.objectives ?? [])]
					.join(" ")
					.toLowerCase()
					.includes(query),
	);
	const rest = extra.filter((q) => matches.includes(q));
	if (!visible.length && !rest.length) return <p className="p-3 text-xs text-subtle-foreground">No matching quests.</p>;
	return (
		<>
			<div className="flex flex-wrap items-center gap-2 border-b border-highlight/10 px-3 py-2 text-[11px] text-subtle-foreground">
				{!scope
					? "Season preview"
					: steps.some((row) => !row.quest)
						? "Guide order · Checks save on this device only and don’t unlock quests."
						: "Quest order"}
				<a
					href={line.source}
					target="_blank"
					rel="noreferrer"
					className="ml-auto flex items-center gap-1 text-brand hover:underline"
				>
					Guide <ArrowUpRight size={12} />
				</a>
			</div>
			{visible.map(({ step, number, quest, key }) => {
				const storageKey = "tarkov-guide-v1:" + scope + ":" + key;
				const source = stepSource(line, step);
				return (
					<div key={key} className="flex items-stretch border-b border-highlight/10 text-xs">
						<div className="flex w-10 shrink-0 justify-center border-r border-highlight/10 bg-brand/[0.04] pt-3 font-mono font-semibold text-brand">
							{number}
						</div>
						<div className="min-w-0 flex-1">
							{quest ? (
								<>
									{renderRow(quest)}
									{scope && <GuideCheck storageKey={storageKey} label={step.name} review />}
									{scope &&
										step.previousId &&
										quest.id !== step.previousId &&
										completed[step.previousId] &&
										!completed[quest.id] && (
											<p className="px-3 py-1 text-warning">
												Completed on the temporary entry. Review this quest before marking it complete.
											</p>
										)}
									{scope &&
										step.objectives?.map((objective) => (
											<GuideCheck key={objective} storageKey={storageKey + ":" + objective} label={objective} review />
										))}
								</>
							) : (
								<div className="px-3 py-2.5">
									<div className="flex items-center gap-2">
										{scope && <GuideCheck storageKey={storageKey} label={step.name} />}
										<strong className="font-medium text-foreground">{step.name}</strong>
										<span className="ml-auto text-right text-subtle-foreground">{step.location}</span>
									</div>
									{step.description && <p className="mt-1 leading-5 text-muted-foreground">{step.description}</p>}
									{step.objectives && (
										<details className="mt-1.5 text-muted-foreground">
											<summary className="cursor-pointer text-brand">{step.objectives.length} objectives</summary>
											{step.objectives.map((objective) => (
												<div key={objective} className="mt-2 flex items-start gap-2">
													{scope && <GuideCheck storageKey={storageKey + ":" + objective} label={objective} />}
													{objective}
												</div>
											))}
										</details>
									)}
								</div>
							)}
						</div>
						{source ? (
							<a
								href={source}
								aria-label={"Wiki for " + step.name}
								title={"Wiki for " + step.name}
								target="_blank"
								rel="noreferrer"
								className="flex size-9 shrink-0 items-center justify-center text-subtle-foreground hover:bg-highlight/5 hover:text-brand"
							>
								<ArrowUpRight size={15} />
							</a>
						) : null}
					</div>
				);
			})}
			{rest.map(renderRow)}
		</>
	);
}
