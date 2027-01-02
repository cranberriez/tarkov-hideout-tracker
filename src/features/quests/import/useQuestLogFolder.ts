"use client";

import { useEffect, useRef, useState } from "react";
import { filterQuestLogFiles, selectionLooksLikeEftLogsFolder } from "@/lib/quests/quest-log-parser";
import { pickLogFolder, readLogFolder, savedLogFolder, type DirectoryHandleLike } from "./log-folder-picker";

export function useQuestLogFolder(input: {
	browseFallback: () => void;
	review: (files: File[], includeSeen: boolean) => void;
	refresh: (files: File[], stillActive: () => boolean) => Promise<string | null>;
}) {
	const [folder, setFolder] = useState<DirectoryHandleLike>();
	const [remember, setRemember] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const operation = useRef(0);
	const supported =
		typeof window !== "undefined" &&
		typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === "function" &&
		"indexedDB" in window;

	useEffect(() => {
		const id = ++operation.current;
		if (supported)
			void savedLogFolder()
				.then((handle) => {
					if (id === operation.current && handle) {
						setFolder(handle);
						setRemember(true);
					}
				})
				.catch(() => {
					/* Private browsing can disable storage. Manual review stays available. */
				});
		return () => {
			operation.current++;
		};
	}, [supported]);
	useEffect(() => {
		if (!notice) return;
		const timer = window.setTimeout(() => setNotice(null), 4200);
		return () => window.clearTimeout(timer);
	}, [notice]);

	async function changeRemember(enabled: boolean) {
		if (busy) return;
		++operation.current;
		if (!enabled && folder) {
			setBusy(true);
			try {
				await savedLogFolder(null);
			} catch {
				setError("Could not forget the folder. Check browser storage settings.");
				return;
			} finally {
				setBusy(false);
			}
			setFolder(undefined);
		}
		setRemember(enabled);
		setError(null);
	}

	async function run(action: "choose" | "review" | "refresh") {
		if (busy) return;
		const id = ++operation.current;
		const current = () => operation.current === id;
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			const handle = action === "choose" ? await pickLogFolder(folder) : folder;
			if (!current() || handle === null) return;
			if (!handle) {
				input.browseFallback();
				return;
			}
			if (
				action !== "choose" &&
				(await handle.queryPermission({ mode: "read" })) !== "granted" &&
				(await handle.requestPermission({ mode: "read" })) !== "granted"
			) {
				setError("Folder access is off. Choose the Logs folder again to reconnect.");
				return;
			}
			const files = await readLogFolder(handle);
			if (!current()) return;
			if (!selectionLooksLikeEftLogsFolder(files) || !filterQuestLogFiles(files).matched.length) {
				setError("Choose the EFT Logs folder or a log_ session with push notifications.");
				return;
			}
			if (action === "choose" && remember) {
				try {
					await savedLogFolder(handle);
					if (current()) setFolder(handle);
				} catch {
					setError("This browser could not remember the folder. You can still import manually.");
				}
			}
			if (!current()) return;
			if (action === "refresh") {
				const message = await input.refresh(files, current);
				if (current()) setNotice(message);
			} else input.review(files, action === "review");
		} catch {
			if (current()) setError("Could not read the saved logs. Choose the Logs folder again.");
		} finally {
			if (current()) setBusy(false);
		}
	}
	return {
		supported,
		folder,
		remember,
		changeRemember,
		busy,
		error,
		notice,
		choose: () => run("choose"),
		review: () => run("review"),
		refresh: () => run("refresh"),
	};
}
