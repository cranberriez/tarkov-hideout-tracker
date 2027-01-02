import { Settings2 } from "lucide-react";
import { MAP_EXPLORER_MAPS } from "@/lib/cfg/map-explorer";
import { getQuestMapGroupKey, orderQuestMaps, NO_QUEST_MAP_GROUP_KEY } from "../quest-map-groups";
import { useState } from "react";
import {
	DropdownMenu,
	DropdownMenuTrigger,
	DropdownMenuContent,
	DropdownMenuCheckboxItem,
	DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

export function useMapAccess(scope: string) {
	const key = "tarkov-raid-access-v1:" + scope;
	function readBlocked(): Set<string> {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
			if (Array.isArray(saved)) return new Set(saved.filter((k) => typeof k === "string"));
		} catch {}
		return new Set();
	}
	const [state, setState] = useState(() => ({ key, blocked: readBlocked() }));
	const { blocked } = state;
	const [error, setError] = useState(false);
	if (state.key !== key) {
		setState({ key, blocked: readBlocked() });
		setError(false);
	}
	function toggle(map: string) {
		const next = new Set(blocked);
		if (!next.delete(map)) next.add(map);
		setState({ key, blocked: next });
		try {
			localStorage.setItem(key, JSON.stringify([...next]));
			setError(false);
		} catch {
			setError(true);
		}
	}
	return { blocked, toggle, error };
}

export function QuestMapAccess({
	maps,
	access,
}: {
	maps: readonly { key: string; name: string }[];
	access: ReturnType<typeof useMapAccess>;
}) {
	const choices = new Map<string, { key: string; name: string }>();
	for (const map of [...maps, ...MAP_EXPLORER_MAPS]) {
		const key = getQuestMapGroupKey(map.key);
		if (key !== NO_QUEST_MAP_GROUP_KEY && !choices.has(key)) choices.set(key, { key, name: map.name });
	}
	const availableMaps = orderQuestMaps([...choices.values()]);
	const count = availableMaps.filter((m) => access.blocked.has(m.key)).length;
	return (
		<div className="flex items-center gap-2 text-xs">
			{access.error && (
				<span role="alert" className="text-warning">
					Access settings could not be saved.
				</span>
			)}
			<DropdownMenu>
				<DropdownMenuTrigger
					title={count ? "Map access · " + count + " hidden" : "Map access"}
					aria-label={count ? "Map access · " + count + " hidden" : "Map access"}
					className="flex items-center gap-1.5 rounded border border-highlight/10 px-2 py-1.5 text-muted-foreground hover:text-brand"
				>
					<Settings2 size={14} />
					<span className="whitespace-nowrap @max-[540px]/raid:sr-only lg:max-xl:sr-only">
						Map access{count > 0 ? " · " + count + " hidden" : ""}
					</span>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					className="max-h-[65vh] w-64 overflow-y-auto border-highlight/15 bg-[var(--card-bg)] text-foreground"
				>
					<DropdownMenuLabel>Maps you can enter</DropdownMenuLabel>
					<p className="px-2 pb-2 text-xs text-muted-foreground">
						Include maps reachable by transit. Uncheck a map to hide it from raid plans and exclude quests limited to
						inaccessible maps.
					</p>
					{availableMaps.map((m) => (
						<DropdownMenuCheckboxItem
							key={m.key}
							checked={!access.blocked.has(m.key)}
							onCheckedChange={() => access.toggle(m.key)}
							onSelect={(e) => e.preventDefault()}
						>
							{m.name} {access.blocked.has(m.key) && <span className="text-xs text-danger">No access</span>}
						</DropdownMenuCheckboxItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
