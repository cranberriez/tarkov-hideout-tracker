import { ChevronDown, ChevronRight, Crown, Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function QuestGroupHeader({
	label,
	count,
	collapsed,
	onClick,
	image,
	nested = false,
	essential = false,
	loyaltyLevel,
	progress,
	series = false,
}: {
	label: string;
	count: number;
	collapsed: boolean;
	onClick: () => void;
	image?: string | null;
	nested?: boolean;
	essential?: boolean;
	loyaltyLevel?: number;
	progress?: { completed: number; total: number };
	series?: boolean;
}) {
	return (
		<button
			type="button"
			aria-expanded={!collapsed}
			onClick={onClick}
			className={cn(
				"flex w-full cursor-pointer items-center gap-2.5 border-b border-highlight/10 px-3 text-left font-semibold transition-colors",
				series
					? "h-7 pl-10 text-xs text-muted-foreground hover:bg-highlight/5"
					: progress
						? "h-11 border-t bg-[var(--surface-raised)] text-sm text-foreground hover:bg-highlight/10"
						: nested
							? "h-7 bg-highlight/[0.025] pl-6 text-[11px] text-muted-foreground hover:bg-highlight/[0.06]"
							: "h-9 border-t bg-[var(--surface-raised)] text-[13px] text-foreground hover:bg-highlight/10",
			)}
		>
			{collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
			{image && <img src={image} alt="" className="size-7 rounded-full object-cover" />}
			{essential && <Star size={13} className="w-5 fill-current text-warning" />}
			{loyaltyLevel ? (
				<>
					<span
						aria-hidden
						className="flex w-5 translate-y-px items-center justify-center font-serif text-[15px] font-bold leading-none text-brand"
					>
						{loyaltyLevel === 4 ? <Crown size={17} className="text-warning" /> : ["", "I", "II", "III"][loyaltyLevel]}
					</span>
					<span className="sr-only">{label}</span>
					<span aria-hidden className="min-w-0 flex-1 truncate">
						{loyaltyLevel === 4 ? "Max loyalty" : "Loyalty level"}
					</span>
				</>
			) : (
				<span className="min-w-0 flex-1 truncate">{label}</span>
			)}

			{progress && (
				<span
					title={progress.completed + " of " + progress.total + " trader quests completed"}
					className="flex items-center gap-2 text-[11px] font-normal tabular-nums text-muted-foreground"
				>
					<span className="h-1 w-14 overflow-hidden rounded-full bg-highlight/10 @min-[700px]:w-24">
						<span
							className="block h-full rounded-full bg-brand"
							style={{ width: (100 * progress.completed) / progress.total + "%" }}
						/>
					</span>
					<span>
						{progress.completed} / {progress.total}
						<span className="sr-only"> completed</span>
					</span>
				</span>
			)}
			{progress ? (
				<span className="sr-only">{count} shown</span>
			) : (
				<span className="font-mono text-[11px] font-normal tabular-nums text-subtle-foreground">{count}</span>
			)}
		</button>
	);
}
