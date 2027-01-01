import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QuestDataAlert({
	title,
	message,
	retry,
	busy,
	blocking = false,
}: {
	title: string;
	message: string;
	retry: () => void;
	busy: boolean;
	blocking?: boolean;
}) {
	return (
		<div
			role="alert"
			className={
				blocking
					? "mx-auto flex w-full max-w-lg items-start gap-3 rounded-md border border-danger/30 bg-danger-surface/30 p-4"
					: "flex max-h-[25dvh] shrink-0 items-start gap-2 overflow-y-auto border-b border-warning/25 bg-warning-surface/40 px-3 py-2"
			}
		>
			<AlertTriangle
				aria-hidden
				className={blocking ? "mt-0.5 size-5 shrink-0 text-danger" : "mt-0.5 size-4 shrink-0 text-warning"}
			/>
			<div className="min-w-0 flex-1 text-sm text-foreground">
				<strong className="font-semibold">{title}</strong>{" "}
				<span className="text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">{message}</span>
			</div>
			<Button
				type="button"
				size="xs"
				tone={blocking ? "danger" : "warning"}
				variant="soft"
				disabled={busy}
				onClick={retry}
				className="shrink-0"
			>
				<RefreshCw aria-hidden className={busy ? "size-3.5 motion-safe:animate-spin" : "size-3.5"} />
				{busy ? "Retrying..." : "Retry"}
			</Button>
		</div>
	);
}
