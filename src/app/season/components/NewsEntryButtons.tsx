"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setEntryStatusAction } from "./news-actions";

type EntryStatus = "draft" | "preview" | "published" | "hidden";

export function NewsEntryButtons({ id, status }: { id: string; status: EntryStatus }) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState<string | null>(null);

	const change = (next: EntryStatus) =>
		startTransition(async () => {
			setError(null);
			try {
				const result = await setEntryStatusAction(id, next);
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
		<span className="inline-flex items-center gap-1.5">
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
