import { LocalDateTime } from "@/components/ui/LocalDateTime";

export function SeasonLaunchDate({
	season,
	dateOnly,
}: {
	season: { startsAt: number | null; launchWindow: string };
	dateOnly?: boolean;
}) {
	if (season.startsAt === null) return <>{season.launchWindow} · Exact start TBD</>;

	return <LocalDateTime timestamp={season.startsAt} dateOnly={dateOnly} />;
}
