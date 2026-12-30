import type { QuestWorkspaceQuest } from "@/types/quests";
import { GAME_MODE_CONFIG, GAME_MODES, type GameMode, type RaidMode } from "../game-mode";
import type { ParsedQuestEventType, QuestLogParseResult, ResolvedAggregatedQuestEvent } from "./quest-log-parser.ts";
import { collectTransitivePrerequisiteIds } from "./sensitive-quest-backfill";

export type ImportGameMode = GameMode;
export const IMPORT_GAME_MODES = GAME_MODES;

export interface QuestImportRow {
	questId: string;
	quest: QuestWorkspaceQuest;
	raidMode: RaidMode;
	types: ParsedQuestEventType[];
	hasStarted: boolean;
	hasCompleted: boolean;
	occurrenceCount: number;
	eventCount: number;
	latestTimestamp: Date | null;
	sourceFiles: string[];
}

export type QuestImportBuckets = Record<RaidMode, QuestImportRow[]> & {
	unknownMode: ResolvedAggregatedQuestEvent[];
};

export interface QuestImportSelectionState {
	[questId: string]: boolean;
}

export interface QuestImportApplicationResult {
	mode: ImportGameMode;
	importedQuestIds: string[];
	prerequisiteQuestIds: string[];
	blockedSensitiveQuestIds: string[];
	nextCompletedQuests: Record<string, boolean>;
	nextQuestsWithItems: Record<string, boolean>;
	nextGameMode: ImportGameMode;
}

export const QUEST_LOG_IMPORT_SEEN_FILES_KEY = "tarkov-hideout:quest-log-import:seen-files:v1";
export const ENABLE_QUEST_LOG_FILE_DEDUPE = true;

export function buildQuestImportBuckets(parseResult: QuestLogParseResult): QuestImportBuckets {
	const rowsByRaidMode = Object.fromEntries(
		GAME_MODES.map((mode) => {
			const { raidMode } = GAME_MODE_CONFIG[mode];
			return [raidMode, buildModeRows(parseResult.resolvedGroups, raidMode)];
		}),
	) as Record<RaidMode, QuestImportRow[]>;
	const unknownMode = parseResult.resolvedGroups.filter((group) => group.quest && group.raidMode === "unknown");

	return { ...rowsByRaidMode, unknownMode };
}

export function applyQuestImportSelection(input: {
	mode: ImportGameMode;
	rows: QuestImportRow[];
	autoCompleteSelections: QuestImportSelectionState;
	completedQuests: Record<string, boolean>;
	questsWithItems: Record<string, boolean>;
	questsById: ReadonlyMap<string, QuestWorkspaceQuest>;
	allowedSensitiveBackfillQuestIds?: string[];
	deniedSensitiveBackfillQuestIds?: string[];
}) {
	const nextCompletedQuests = { ...input.completedQuests };
	const nextQuestsWithItems = { ...input.questsWithItems };
	const importedQuestIds: string[] = [];
	const prerequisiteQuestIds = new Set<string>();
	const blockedSensitiveQuestIds = new Set<string>();
	const allowedSensitiveQuestIds = new Set(input.allowedSensitiveBackfillQuestIds ?? []);
	const deniedSensitiveQuestIds = new Set(input.deniedSensitiveBackfillQuestIds ?? []);

	for (const row of input.rows) {
		if (!row.hasCompleted) {
			continue;
		}

		if (!nextCompletedQuests[row.questId]) {
			nextCompletedQuests[row.questId] = true;
			importedQuestIds.push(row.questId);
		}
		nextQuestsWithItems[row.questId] = false;

		if (!input.autoCompleteSelections[row.questId]) {
			continue;
		}

		const traversalResult = collectTransitivePrerequisiteIds([row.questId], input.questsById, {
			allowedSensitiveQuestIds,
			deniedSensitiveQuestIds,
		});
		for (const questId of traversalResult.blockedSensitiveQuestIds) {
			blockedSensitiveQuestIds.add(questId);
		}

		const prerequisiteIds = traversalResult.prerequisiteIds;
		for (const prerequisiteId of prerequisiteIds) {
			if (!nextCompletedQuests[prerequisiteId]) {
				prerequisiteQuestIds.add(prerequisiteId);
			}
			nextCompletedQuests[prerequisiteId] = true;
			nextQuestsWithItems[prerequisiteId] = false;
		}
	}

	return {
		mode: input.mode,
		importedQuestIds,
		prerequisiteQuestIds: Array.from(prerequisiteQuestIds).sort((left, right) => left.localeCompare(right)),
		blockedSensitiveQuestIds: Array.from(blockedSensitiveQuestIds).sort((left, right) => left.localeCompare(right)),
		nextCompletedQuests,
		nextQuestsWithItems,
		nextGameMode: input.mode,
	} satisfies QuestImportApplicationResult;
}

export function setAllQuestImportSelections(rows: QuestImportRow[], nextValue: boolean) {
	const nextSelections: QuestImportSelectionState = {};
	for (const row of rows) {
		nextSelections[row.questId] = nextValue;
	}
	return nextSelections;
}

export function filterIncompleteQuestImportRows(input: {
	rows: QuestImportRow[];
	completedQuests: Record<string, boolean>;
	availableQuestIds: ReadonlySet<string>;
}) {
	return input.rows.filter((row) => {
		if (input.completedQuests[row.questId]) {
			return false;
		}

		if (row.hasCompleted) {
			return true;
		}

		if (!row.hasStarted) {
			return true;
		}

		return !input.availableQuestIds.has(row.questId);
	});
}

type LogFileMetadata = { name: string; size?: number; lastModified?: number };

function fileMetadata(file: LogFileMetadata) {
	return {
		name: file.name,
		size: file.size ?? null,
		lastModified: file.lastModified ?? null,
	};
}

export function createQuestLogFileFingerprint(file: LogFileMetadata, applicationLogs: readonly LogFileMetadata[] = []) {
	return JSON.stringify({
		...fileMetadata(file),
		// Preserve existing fingerprints for sessions without companion logs.
		applicationLogs: applicationLogs.length
			? applicationLogs.map(fileMetadata).sort((a, b) => a.name.localeCompare(b.name))
			: undefined,
	});
}

export function parseQuestLogProcessedFileModes(rawValue: unknown) {
	const processedFiles = new Map<string, Set<ImportGameMode>>();
	if (!Array.isArray(rawValue)) {
		return processedFiles;
	}

	for (const item of rawValue) {
		if (typeof item === "string") {
			// Legacy entries treated the entire fingerprint as seen. Preserve that
			// behavior instead of unexpectedly resurfacing old imports.
			processedFiles.set(item, new Set(IMPORT_GAME_MODES));
			continue;
		}

		if (!item || typeof item !== "object" || Array.isArray(item)) {
			continue;
		}

		const record = item as Record<string, unknown>;
		if (typeof record.fingerprint !== "string" || !Array.isArray(record.processedModes)) {
			continue;
		}

		const processedModes = new Set(record.processedModes.filter(isImportGameMode));
		if (processedModes.size > 0) {
			processedFiles.set(record.fingerprint, processedModes);
		}
	}

	return processedFiles;
}

export function readQuestLogProcessedFileModes() {
	if (typeof window === "undefined") {
		return new Map<string, Set<ImportGameMode>>();
	}

	try {
		const rawValue = window.localStorage.getItem(QUEST_LOG_IMPORT_SEEN_FILES_KEY);
		if (!rawValue) {
			return new Map<string, Set<ImportGameMode>>();
		}
		const parsed = JSON.parse(rawValue) as unknown;
		return parseQuestLogProcessedFileModes(parsed);
	} catch {
		return new Map<string, Set<ImportGameMode>>();
	}
}

export function writeQuestLogProcessedFileModes(processedFiles: ReadonlyMap<string, ReadonlySet<ImportGameMode>>) {
	if (typeof window === "undefined") {
		return;
	}

	const serialized = Array.from(processedFiles.entries())
		.map(([fingerprint, processedModes]) => ({
			fingerprint,
			processedModes: IMPORT_GAME_MODES.filter((mode) => processedModes.has(mode)),
		}))
		.filter((record) => record.processedModes.length > 0)
		.sort((left, right) => left.fingerprint.localeCompare(right.fingerprint));

	window.localStorage.setItem(QUEST_LOG_IMPORT_SEEN_FILES_KEY, JSON.stringify(serialized));
}

export function toParsedRaidMode(mode: ImportGameMode): RaidMode {
	return GAME_MODE_CONFIG[mode].raidMode;
}

function isImportGameMode(value: unknown): value is ImportGameMode {
	return typeof value === "string" && IMPORT_GAME_MODES.includes(value as ImportGameMode);
}

function buildModeRows(groups: ResolvedAggregatedQuestEvent[], raidMode: RaidMode): QuestImportRow[] {
	const rows = new Map<string, QuestImportRow>();

	for (const group of groups) {
		if (!group.quest || group.raidMode !== raidMode) {
			continue;
		}

		const existing = rows.get(group.questId);
		if (!existing) {
			rows.set(group.questId, {
				questId: group.questId,
				quest: group.quest,
				raidMode,
				types: [group.type],
				hasStarted: group.type === "started",
				hasCompleted: group.type === "completed",
				occurrenceCount: group.occurrenceCount,
				eventCount: group.eventCount,
				latestTimestamp: group.latestTimestamp,
				sourceFiles: [...group.sourceFiles],
			});
			continue;
		}

		if (!existing.types.includes(group.type)) {
			existing.types.push(group.type);
			existing.types.sort((left, right) => left.localeCompare(right));
		}
		existing.hasStarted = existing.hasStarted || group.type === "started";
		existing.hasCompleted = existing.hasCompleted || group.type === "completed";
		existing.occurrenceCount += group.occurrenceCount;
		existing.eventCount += group.eventCount;
		if (group.latestTimestamp && (!existing.latestTimestamp || group.latestTimestamp > existing.latestTimestamp)) {
			existing.latestTimestamp = group.latestTimestamp;
		}
		for (const sourceFile of group.sourceFiles) {
			if (!existing.sourceFiles.includes(sourceFile)) {
				existing.sourceFiles.push(sourceFile);
			}
		}
	}

	return Array.from(rows.values()).sort((left, right) => {
		const leftTime = left.latestTimestamp?.getTime() ?? 0;
		const rightTime = right.latestTimestamp?.getTime() ?? 0;
		return rightTime - leftTime || left.quest.name.localeCompare(right.quest.name);
	});
}
