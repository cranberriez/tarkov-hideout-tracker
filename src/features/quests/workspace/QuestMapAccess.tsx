import { Settings2 } from "lucide-react";
import { useState } from "react";
import {
	DropdownMenu,
	DropdownMenuTrigger,
	DropdownMenuContent,
	DropdownMenuCheckboxItem,
	DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import type { HubGroup } from "./quest-hub";

export function useMapAccess(scope: string) {
	const key = "tarkov-raid-access-v1:" + scope;
	const [blocked, setBlocked] = useState<Set<string>>(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
			if (Array.isArray(saved)) return new Set(saved.filter((k) => typeof k === "string"));
		} catch {}
		return new Set();
	});
	const [error, setError] = useState(false);
	function toggle(map: string) {
		const next = new Set(blocked);
		if (!next.delete(map)) next.add(map);
		setBlocked(next);
		try {
			localStorage.setItem(key, JSON.stringify([...next]));
			setError(false);
		} catch {
			setError(true);
		}
	}
	return { blocked, toggle, error };
}

export function QuestMapAccess({ maps, access }: { maps: HubGroup[]; access: ReturnType<typeof useMapAccess> }) {
	const count = maps.filter((m) => access.blocked.has(m.key)).length;
	return (
		<div className="flex items-center gap-2 text-xs">
			{access.error && (
				<span role="alert" className="text-warning">
					Access settings could not be saved.
				</span>
			)}
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label={count ? "Map access · " + count + " hidden" : "Map access"}
					className="flex items-center gap-1.5 rounded border border-highlight/10 px-2 py-1.5 text-muted-foreground hover:text-brand"
				>
					<Settings2 size={14} />
					<span className="hidden sm:inline">Map access{count > 0 ? " · " + count + " hidden" : ""}</span>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					className="max-h-[65vh] w-64 overflow-y-auto border-highlight/15 bg-[var(--card-bg)] text-foreground"
				>
					<DropdownMenuLabel>Maps you can enter</DropdownMenuLabel>
					<p className="px-2 pb-2 text-xs text-muted-foreground">
						Include maps reachable by transit. Uncheck a map to hide it from this raid plan.
					</p>
					{maps.map((m) => (
						<DropdownMenuCheckboxItem
							key={m.key}
							checked={!access.blocked.has(m.key)}
							onCheckedChange={() => access.toggle(m.key)}
							onSelect={(e) => e.preventDefault()}
						>
							{m.name}
						</DropdownMenuCheckboxItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
