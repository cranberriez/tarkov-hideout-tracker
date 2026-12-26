const calendarDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function SeasonLaunchDate({ season }: { season: { startsOn: string } }) {
	return <time dateTime={season.startsOn}>{calendarDate.format(new Date(season.startsOn))}</time>;
}
