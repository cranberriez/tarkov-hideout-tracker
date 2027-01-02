import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

export function QuestPaneWidth({ wide, onToggle }: { wide: boolean; onToggle: () => void }) {
	return (
		<button
			type="button"
			className="hidden h-7 shrink-0 items-center gap-1.5 rounded px-2 text-xs font-medium text-muted-foreground hover:bg-highlight/5 hover:text-brand lg:flex"
			onClick={onToggle}
		>
			{wide ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
			{wide ? "Split view" : "Full width"}
		</button>
	);
}
