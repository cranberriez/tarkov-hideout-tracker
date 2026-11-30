"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};
const getBrowserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const getServerTimeZone = () => "UTC";

export function LocalDateTime({ timestamp, dateOnly = false }: { timestamp: number; dateOnly?: boolean }) {
	const timeZone = useSyncExternalStore(noSubscription, getBrowserTimeZone, getServerTimeZone);
	const label = new Intl.DateTimeFormat("en-US", {
		timeZone,
		month: "short",
		day: "numeric",
		year: "numeric",
		...(dateOnly ? {} : { hour: "numeric", minute: "2-digit", timeZoneName: "short" }),
	}).format(timestamp);

	return <time dateTime={new Date(timestamp).toISOString()}>{label}</time>;
}
