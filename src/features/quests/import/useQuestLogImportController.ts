"use client";

import { useMemo, useReducer, useRef, type InputHTMLAttributes } from "react";
import { getSeason } from "@/lib/cfg/seasons";
import { useRouter } from "next/navigation";
import type { PlayerProfileState } from "@/lib/stores/useUserStore";
import { useUserStore } from "@/lib/stores/useUserStore";
import {
	ENABLE_QUEST_LOG_FILE_DEDUPE,
	IMPORT_GAME_MODES,
	QUEST_LOG_IMPORT_SEEN_FILES_KEY,
	applyQuestImportSelection,
	buildQuestImportBuckets,
	createQuestLogFileFingerprint,
	readQuestLogProcessedFileModes,
	setAllQuestImportSelections,
	toParsedRaidMode,
	writeQuestLogProcessedFileModes,
	type ImportGameMode,
	type QuestImportRow,
} from "@/lib/quests/quest-log-import";
import {
	filterQuestLogFiles,
	logSessionKey,
	readSessionModes,
	getPreWipeQuestLogFileNames,
	parseQuestLogFiles,
	selectionLooksLikeEftLogsFolder,
} from "@/lib/quests/quest-log-parser";
import type { QuestWorkspaceQuest } from "@/types/quests";
import {
	buildCompletionMessage,
	buildModeImportViewModels,
	buildReviewImportViewModel,
	getModeRows,
	getSelectionKey,
	initialQuestLogImportState,
	questLogImportReducer,
} from "./quest-log-import-model";
import { collectDroppedFiles, pickLogFolder } from "./log-folder-picker";

type DirectoryInputAttributes = InputHTMLAttributes<HTMLInputElement> & {
	webkitdirectory?: string;
	directory?: string;
};

export function useQuestLogImportController(input: {
	quests: QuestWorkspaceQuest[];
	questsById: ReadonlyMap<string, QuestWorkspaceQuest>;
	gameMode: ImportGameMode;
	profiles: Record<ImportGameMode, PlayerProfileState>;
	availableQuestIdsByMode: Record<ImportGameMode, Set<string>>;
}) {
	const seasonId = useUserStore((state) => state.selectedSeasonId);
	const label = input.gameMode === "KORD" ? getSeason(seasonId).name : input.gameMode;
	const router = useRouter();
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const reviewSeason = useRef(seasonId);
	const [state, dispatch] = useReducer(questLogImportReducer, initialQuestLogImportState);

	const modeModels = useMemo(
		() =>
			buildModeImportViewModels({
				parsedView: state.parsedView,
				profiles: input.profiles,
				availableQuestIdsByMode: input.availableQuestIdsByMode,
			}),
		[input.availableQuestIdsByMode, input.profiles, state.parsedView],
	);
	const reviewModel = useMemo(
		() =>
			buildReviewImportViewModel({
				mode: state.reviewMode,
				modeModels,
				profiles: input.profiles,
				questsById: input.questsById,
				selections: state.autoCompleteSelections,
				allowedSensitiveQuestIds: state.allowedSensitiveBackfillQuestIds,
				deniedSensitiveQuestIds: state.deniedSensitiveBackfillQuestIds,
			}),
		[
			input.profiles,
			input.questsById,
			modeModels,
			state.allowedSensitiveBackfillQuestIds,
			state.autoCompleteSelections,
			state.deniedSensitiveBackfillQuestIds,
			state.reviewMode,
		],
	);

	async function parseSelectedFiles(files: File[], options: { ignoreSeenFiles?: boolean } = {}) {
		reviewSeason.current = seasonId;
		dispatch({ type: "parsingStarted" });
		try {
			if (!selectionLooksLikeEftLogsFolder(files)) {
				dispatch({
					type: "parsingFailed",
					error:
						"That selection does not look like an EFT logs folder. Try ~\\Battlestate Games\\EFT\\Logs or one of its log_* subfolders.",
				});
				return;
			}

			const { matched } = filterQuestLogFiles(files);
			let filesToParse = matched;
			const newFingerprints: string[] = [];
			const preWipeFileNamesFromPath = getPreWipeQuestLogFileNames(matched);
			const applicationLogs = new Map<string, File[]>();
			for (const file of files) {
				if (!/application_\d+\.log$/i.test(file.name)) continue;
				const key = logSessionKey(file);
				const logs = applicationLogs.get(key) ?? [];
				logs.push(file);
				applicationLogs.set(key, logs);
			}

			if (ENABLE_QUEST_LOG_FILE_DEDUPE) {
				const processedFileModes = readQuestLogProcessedFileModes();
				filesToParse = matched.filter((file) => {
					const fingerprint =
						(input.gameMode === "KORD" ? seasonId + ":" : "") +
						createQuestLogFileFingerprint(file, applicationLogs.get(logSessionKey(file)));
					const processedModes = processedFileModes.get(fingerprint);
					const hasUnprocessedMode = options.ignoreSeenFiles || !processedModes || !processedModes.has(input.gameMode);
					if (hasUnprocessedMode) newFingerprints.push(fingerprint);
					return hasUnprocessedMode;
				});
			}

			if (matched.length > 0 && filesToParse.length === 0) {
				dispatch({
					type: "noUnprocessedFiles",
					notice: `No unprocessed ${label} quest logs found in these files.`,
					preWipeIgnoredFileNames: preWipeFileNamesFromPath,
				});
				return;
			}

			const keys = new Set(filesToParse.map(logSessionKey));
			const modes = new Map<string, ReturnType<typeof readSessionModes>>();
			for (const key of keys) {
				const markers: ReturnType<typeof readSessionModes> = [];
				for (const file of applicationLogs.get(key) ?? []) markers.push(...readSessionModes(await file.text()));
				modes.set(
					key,
					markers.sort((a, b) => a.at - b.at),
				);
			}
			const fileInputs = await Promise.all(
				filesToParse.map(async (file) => ({
					name: file.name,
					webkitRelativePath: file.webkitRelativePath,
					text: await file.text(),
					sessionModes: modes.get(logSessionKey(file)),
					seasonId,
					excludedRaidModes: IMPORT_GAME_MODES.filter((mode) => mode !== input.gameMode).map(toParsedRaidMode),
				})),
			);
			const result = parseQuestLogFiles(fileInputs, input.quests);
			const buckets = buildQuestImportBuckets(result);
			dispatch({
				type: "parsingSucceeded",
				parsedView: { result, buckets },
				pendingFingerprints: Array.from(new Set(newFingerprints)).sort((a, b) => a.localeCompare(b)),
				preWipeIgnoredFileNames: result.preWipeIgnoredFiles ?? [],
				selections: prefixSelections(
					input.gameMode,
					setAllQuestImportSelections(getModeRows(buckets, input.gameMode), false),
				),
				reviewMode: input.gameMode,
				error:
					result.totals.filesParsed === 0 ? "No push-notifications log files were found in that selection." : undefined,
			});
		} catch {
			dispatch({
				type: "parsingFailed",
				error: "The selected logs could not be read. Try choosing the EFT logs folder again.",
			});
		}
	}

	function selectCollectedFiles(files: File[]) {
		if (files.length === 0) {
			dispatch({ type: "parsingFailed", error: "No push-notification log files were found in that folder." });
			return;
		}
		selectFiles(files);
	}

	async function chooseFolder() {
		const picked = await pickLogFolder();
		if (picked === undefined) fileInputRef.current?.click();
		else if (picked) selectCollectedFiles(picked);
	}

	async function dropFolder(dataTransfer: DataTransfer) {
		selectCollectedFiles(await collectDroppedFiles(dataTransfer));
	}

	function selectFiles(files: File[]) {
		dispatch({ type: "filesSelected", files });
		if (files.length > 0) void parseSelectedFiles(files);
	}

	function setAllForMode(mode: ImportGameMode, rows: QuestImportRow[], value: boolean) {
		dispatch({
			type: "setSelections",
			selections: prefixSelections(mode, setAllQuestImportSelections(rows, value)),
		});
	}

	function applyImport(mode: ImportGameMode) {
		if (
			mode !== useUserStore.getState().gameMode ||
			(mode === "KORD" && reviewSeason.current !== useUserStore.getState().selectedSeasonId)
		) {
			dispatch({ type: "parsingFailed", error: "Profile changed. Select the logs again." });
			return;
		}
		const rows = state.parsedView ? getModeRows(state.parsedView.buckets, mode) : [];
		if (rows.length === 0) {
			dispatch({ type: "setImportNotice", notice: `No ${label} quests are available to import.` });
			return;
		}
		dispatch({ type: "applyingStarted" });
		const store = useUserStore.getState();
		const targetProfile = store.profiles[mode];
		const result = applyQuestImportSelection({
			mode,
			rows,
			autoCompleteSelections: Object.fromEntries(
				rows.map((row) => [row.questId, state.autoCompleteSelections[getSelectionKey(mode, row.questId)] ?? false]),
			),
			completedQuests: targetProfile.completedQuests,
			questsWithItems: targetProfile.questsWithItems,
			questsById: input.questsById,
			allowedSensitiveBackfillQuestIds: state.allowedSensitiveBackfillQuestIds,
			deniedSensitiveBackfillQuestIds: state.deniedSensitiveBackfillQuestIds,
		});
		if (result.blockedSensitiveQuestIds.length > 0) {
			dispatch({ type: "reviewStarted", mode });
			dispatch({
				type: "setImportNotice",
				notice: "Sensitive prerequisite backfill must be allowed before importing.",
			});
			return;
		}
		if (store.gameMode !== result.nextGameMode) store.setGameMode(result.nextGameMode);
		const targetState = useUserStore.getState();
		targetState.applyQuestCompletionChange({
			complete: Object.keys(result.nextCompletedQuests).filter(
				(questId) => result.nextCompletedQuests[questId] && !targetState.completedQuests[questId],
			),
			uncomplete: Object.keys(targetState.completedQuests).filter(
				(questId) => targetState.completedQuests[questId] && !result.nextCompletedQuests[questId],
			),
		});
		useUserStore.getState().applyProfilePatch({ questsWithItems: result.nextQuestsWithItems });
		router.refresh();

		if (ENABLE_QUEST_LOG_FILE_DEDUPE && state.pendingSeenFileFingerprints.length > 0) {
			const processedFiles = readQuestLogProcessedFileModes();
			for (const fingerprint of state.pendingSeenFileFingerprints) {
				const modes = processedFiles.get(fingerprint) ?? new Set<ImportGameMode>();
				modes.add(mode);
				processedFiles.set(fingerprint, modes);
			}
			writeQuestLogProcessedFileModes(processedFiles);
			dispatch({ type: "fingerprintsCommitted" });
		}
		const summary = {
			mode,
			importedCount: result.importedQuestIds.length,
			prerequisiteCount: result.prerequisiteQuestIds.length,
		};
		dispatch({ type: "importSucceeded", summary, notice: buildCompletionMessage(summary, label) });
	}

	const directoryInputProps: DirectoryInputAttributes = {
		id: "quest-log-folder-upload",
		name: "quest-log-folder-upload",
		type: "file",
		multiple: true,
		webkitdirectory: "",
		directory: "",
		onChange: (event) => {
			selectFiles(Array.from(event.target.files ?? []));
			event.target.value = "";
		},
	};

	return {
		state,
		modeModels,
		reviewModel,
		fileInputRef,
		directoryInputProps,
		commands: {
			chooseFolder: () => void chooseFolder(),
			dropFolder: (dataTransfer: DataTransfer) => void dropFolder(dataTransfer),
			selectFiles,
			clear: () => dispatch({ type: "clear" }),
			clearCache: () => {
				if (typeof window !== "undefined") {
					window.localStorage.removeItem(QUEST_LOG_IMPORT_SEEN_FILES_KEY);
				}
				dispatch({ type: "clearCacheNotice" });
			},
			ignoreCache: () => {
				if (state.selectedFiles.length === 0) return;
				dispatch({ type: "clearCacheNotice" });
				void parseSelectedFiles(state.selectedFiles, { ignoreSeenFiles: true });
			},
			setAllForMode,
			cancelReview: () => dispatch({ type: "clear" }),
			toggleInfo: () => dispatch({ type: "toggleInfo" }),
			allowSensitiveQuest: (questId: string) => dispatch({ type: "sensitiveAllowed", questId }),
			denySensitiveQuest: (questId: string) => dispatch({ type: "sensitiveDenied", questId }),
			applyImport,
		},
	};
}

function prefixSelections(mode: ImportGameMode, selections: Record<string, boolean>) {
	return Object.fromEntries(
		Object.entries(selections).map(([questId, value]) => [getSelectionKey(mode, questId), value]),
	);
}
