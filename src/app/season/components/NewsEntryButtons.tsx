"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setEntryStatusAction, setEndOfTheLineAction } from "./news-actions";

type EntryStatus = "draft" | "preview" | "published" | "hidden";

export function NewsEntryButtons({ id, status, endOfTheLine }: { id: string; status: EntryStatus; endOfTheLine?: boolean }) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState<string | null>(null);

	const change = (next: EntryStatus | boolean) =>
		startTransition(async () => {
			setError(null);
			try {
				const result = typeof next === "boolean" ? await setEndOfTheLineAction(id, next) : await setEntryStatusAction(id, next);
				if (result.ok) router.refresh();
				else setError(result.error);
			} catch {
				setError("request-failed");
			}
		});

	const canPublish = status === "preview" || status === "draft";
	const canHide = status === "preview" || status === "published";
	if (!canPublish && !canHide) return null;

	return (
		<span className="inline-flex flex-wrap items-center gap-1.5">
			{endOfTheLine !== undefined && (
				<label className="inline-flex items-center gap-1 text-xs">
					<input type="checkbox" checked={endOfTheLine} disabled={pending} onChange={(event) => change(event.target.checked)} />
					End of the Line
				</label>
			)}
			{canPublish && (
				<Button size="xs" tone="success" variant="soft" disabled={pending} onClick={() => change("published")}>
					{pending ? "Working…" : "Publish"}
				</Button>
			)}
			{canHide && (
				<Button size="xs" disabled={pending} onClick={() => change("hidden")}>
					Hide
				</Button>
			)}
			{error && (
				<span role="alert" className="text-xs text-danger">
					Failed: {error}
				</span>
			)}
		</span>
	);
}
