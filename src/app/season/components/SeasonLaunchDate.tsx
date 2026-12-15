import { LocalDateTime } from "@/components/ui/LocalDateTime";

export function SeasonLaunchDate({
	season,
	dateOnly,
	showExactStartNote = true,
}: {
	season: { startsAt: number | null; launchWindow: string };
	dateOnly?: boolean;
	showExactStartNote?: boolean;
}) {
	if (season.startsAt === null) {
		return (
			<>
				{season.launchWindow}
				{showExactStartNote && " (exact start TBD)"}
			</>
		);
	}

	return <LocalDateTime timestamp={season.startsAt} dateOnly={dateOnly} />;
}
