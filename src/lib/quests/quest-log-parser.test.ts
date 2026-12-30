import assert from "node:assert/strict";
import test from "node:test";

import type { FullQuest } from "@/types/quests";
import {
	readSessionModes,
	logSessionKey,
	aggregateQuestEvents,
	dedupeQuestEvents,
	filterQuestLogFiles,
	parseQuestLogFile,
	parseQuestLogFiles,
	selectionLooksLikeEftLogsFolder,
} from "./quest-log-parser.ts";

function makeQuest(overrides: Partial<FullQuest> & Pick<FullQuest, "id" | "name">): FullQuest {
	return {
		id: overrides.id,
		name: overrides.name,
		normalizedName: overrides.normalizedName ?? overrides.name.toLowerCase().replace(/\s+/g, "-"),
		experience: overrides.experience ?? 1000,
		trader: overrides.trader ?? {
			id: "prapor",
			name: "Prapor",
			normalizedName: "prapor",
			imageLink: null,
			image4xLink: null,
		},
		taskRequirements: overrides.taskRequirements ?? [],
		traderRequirements: overrides.traderRequirements ?? [],
		otherRequirements: overrides.otherRequirements ?? [],
		requiredPrestige: overrides.requiredPrestige ?? null,
		objectives: overrides.objectives ?? [],
		wikiLink: overrides.wikiLink ?? null,
		minPlayerLevel: overrides.minPlayerLevel ?? 1,
		kappaRequired: overrides.kappaRequired ?? false,
		lightkeeperRequired: overrides.lightkeeperRequired ?? false,
		factionName: overrides.factionName ?? null,
		map: overrides.map ?? null,
	};
}

test("parseQuestLogFile tags pvp and pve quest events from the latest preceding signals", () => {
	const logText = `
2026-05-15 10:00:00.000 {"type":"userConfirmed","raidMode":"Online","mode":"deathmatch"}
2026-05-15 10:00:05.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 10,
    "templateId": "quest-alpha description [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}
2026-05-15 10:00:08.000 https://gw-pve.escapefromtarkov.com/push/notifications
2026-05-15 10:00:09.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "quest-alpha successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": true,
    "items": {
      "data": [
        {
          "_tpl": "reward-bolts",
          "upd": {
            "StackObjectsCount": 2,
            "SpawnedInSession": true
          }
        }
      ]
    }
  }
}`;

	const events = parseQuestLogFile(logText, "push-notifications_000.log");

	assert.equal(events.length, 2);
	assert.equal(events[0]?.raidMode, "pvp");
	assert.equal(events[1]?.raidMode, "pve");
	assert.equal(events[1]?.rewards[0]?.templateId, "reward-bolts");
	assert.equal(events[1]?.rewards[0]?.spawnedInSession, true);
});

test("parseQuestLogFile inherits pvp mode from a prior multiline UserConfirmed payload", () => {
	const logText = `
2026-05-15 10:00:00.000 UserConfirmed
{
  "type": "userConfirmed",
  "raidMode": "Online",
  "mode": "deathmatch"
}
2026-05-15 10:00:05.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "quest-alpha successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`;

	const events = parseQuestLogFile(logText, "push-notifications_000.log");

	assert.equal(events.length, 1);
	assert.equal(events[0]?.raidMode, "pvp");
});

test("parseQuestLogFile keeps seasonal websocket mode when UserConfirmed says deathmatch", () => {
	const logText = `
2026-08-27 03:14:08.841 NotificationManager: new params received url: ws:wss://wsn-pvp-season-02.escapefromtarkov.com/push/notifier/getwebsocket/token
2026-08-27 03:22:39.296 Got notification | UserConfirmed
{
  "type": "userConfirmed",
  "mode": "deathmatch"
}
2026-08-27 03:22:45.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "quest-seasonal successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}
2026-08-27 03:30:00.000 NotificationManager: new params received url: ws:wss://wsn-01.escapefromtarkov.com/push/notifier/getwebsocket/token
2026-08-27 03:30:05.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 10,
    "templateId": "quest-regular description [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`;

	const events = parseQuestLogFile(logText, "push-notifications_000.log");

	assert.equal(events.length, 2);
	assert.equal(events[0]?.raidMode, "kord");
	assert.equal(events[1]?.raidMode, "pvp");
});

test("parseQuestLogFiles can exclude a processed mode while retaining other modes in one file", () => {
	const seasonalQuest = makeQuest({ id: "quest-seasonal", name: "Seasonal Quest" });
	const regularQuest = makeQuest({ id: "quest-regular", name: "Regular Quest" });
	const result = parseQuestLogFiles(
		[
			{
				name: "push-notifications_000.log",
				excludedRaidModes: ["kord"],
				text: `
2026-08-27 03:14:08.841 ws:wss://wsn-pvp-season-02.escapefromtarkov.com/push/notifier/getwebsocket/token
2026-08-27 03:14:10.000 Got notification | ChatMessageReceived
{"message":{"type":12,"templateId":"quest-seasonal successMessageText","hasRewards":false}}
2026-08-27 03:30:00.000 ws:wss://wsn-01.escapefromtarkov.com/push/notifier/getwebsocket/token
2026-08-27 03:30:05.000 Got notification | ChatMessageReceived
{"message":{"type":12,"templateId":"quest-regular successMessageText","hasRewards":false}}
`,
			},
		],
		[seasonalQuest, regularQuest],
	);

	assert.deepEqual(
		result.events.map((event) => event.questId),
		["quest-regular"],
	);
	assert.equal(result.totals.kordEvents, 0);
	assert.equal(result.totals.pvpEvents, 1);
});

test("dedupeQuestEvents collapses repeated deliveries within one second and keeps tally", () => {
	const events = parseQuestLogFile(
		`
2026-05-15 10:00:00.000 {"type":"userConfirmed","mode":"deathmatch"}
2026-05-15 10:00:05.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "quest-alpha successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}
2026-05-15 10:00:05.700 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "quest-alpha successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`,
		"push-notifications_001.log",
	);

	const deduped = dedupeQuestEvents(events);
	const groups = aggregateQuestEvents(deduped);

	assert.equal(deduped.length, 1);
	assert.equal(deduped[0]?.occurrenceCount, 2);
	assert.equal(groups[0]?.occurrenceCount, 2);
	assert.equal(groups[0]?.eventCount, 1);
});

test("parseQuestLogFiles separates unresolved quest ids and unknown raid mode", () => {
	const result = parseQuestLogFiles(
		[
			{
				name: "push-notifications_010.log",
				text: `
2026-05-15 10:00:05.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 10,
    "templateId": "quest-missing description [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`,
			},
			{
				name: "other.log",
				text: "ignored",
			},
		],
		[makeQuest({ id: "quest-known", name: "Known Quest" })],
	);

	assert.equal(result.totals.filesScanned, 2);
	assert.equal(result.totals.filesParsed, 1);
	assert.equal(result.totals.filesIgnored, 1);
	assert.equal(result.totals.unknownEvents, 1);
	assert.equal(result.resolvedGroups.length, 0);
	assert.equal(result.unresolvedGroups.length, 1);
	assert.equal(result.unresolvedGroups[0]?.questId, "quest-missing");
});

test("parseQuestLogFile ignores quest events before the current wipe cutoff", () => {
	const events = parseQuestLogFile(
		`
2025-11-14 23:59:59.999 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "pre-wipe successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}
2025-11-15 00:00:00.000 Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "post-wipe successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`,
		"push-notifications_000.log",
	);

	assert.deepEqual(
		events.map((event) => event.questId),
		["post-wipe"],
	);
});

test("parseQuestLogFiles uses log folder date as cutoff fallback when event timestamp is missing", () => {
	const result = parseQuestLogFiles(
		[
			{
				name: "push-notifications_000.log",
				webkitRelativePath: "Logs/log_2025.11.14_23-00-00_1.0.0.0/push-notifications_000.log",
				text: `
Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "pre-wipe successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`,
			},
			{
				name: "push-notifications_001.log",
				webkitRelativePath: "Logs/log_2025.11.15_00-00-00_1.0.0.0/push-notifications_001.log",
				text: `
Got notification | ChatMessageReceived
{
  "message": {
    "type": 12,
    "templateId": "post-wipe successMessageText [prapor] [0]",
    "uid": "54cb50c76803fa8b248b4571",
    "hasRewards": false
  }
}`,
			},
		],
		[makeQuest({ id: "post-wipe", name: "Post Wipe" })],
	);

	assert.deepEqual(
		result.events.map((event) => event.questId),
		["post-wipe"],
	);
	assert.deepEqual(result.preWipeIgnoredFiles, ["push-notifications_000.log"]);
	assert.equal(result.totals.preWipeFilesIgnored, 1);
	assert.equal(result.totals.preWipeEventsIgnored, 1);
	assert.equal(result.resolvedGroups.length, 1);
	assert.equal(result.unresolvedGroups.length, 0);
});

test("filterQuestLogFiles only keeps push-notification logs inside Logs or log_* folders", () => {
	const files = [
		{
			name: "push-notifications_001.log",
			webkitRelativePath: "Logs/log_2026_05_15/push-notifications_001.log",
		},
		{
			name: "push-notifications_002.log",
			webkitRelativePath: "Desktop/push-notifications_002.log",
		},
		{
			name: "application.log",
			webkitRelativePath: "Logs/log_2026_05_15/application.log",
		},
	];

	const result = filterQuestLogFiles(files);

	assert.deepEqual(
		result.matched.map((file) => file.name),
		["push-notifications_001.log"],
	);
	assert.equal(selectionLooksLikeEftLogsFolder(files), true);
});

test("selectionLooksLikeEftLogsFolder rejects selections without Logs or log_* paths", () => {
	const files = [
		{
			name: "random.txt",
			webkitRelativePath: "Users/jakev/Documents/random.txt",
		},
	];

	assert.equal(selectionLooksLikeEftLogsFolder(files), false);
});

test("application session signals disambiguate modern seasonal logs and isolate archived characters", () => {
	const name = "2026.12.27_11-00-00_1.4 push-notifications_000.log";
	assert.equal(logSessionKey({ name }), logSessionKey({ name: name.replace("push-notifications", "application") }));
	const sessionModes = readSessionModes("2026-12-27 11:00:00.000|1.4|Info|application|Session mode: PvpSeason");
	const text =
		'2026-12-27 11:01:00.000|Info|push-notifications|Got notification | ChatMessageReceived\n{"message":{"type":12,"templateId":"quest successMessageText"}}';
	const result = parseQuestLogFiles([{ name, text, sessionModes, seasonId: "season-2" }], []);
	assert.equal(result.totals.kordEvents, 1);
	assert.equal(parseQuestLogFiles([{ name, text, sessionModes, seasonId: "season-1" }], []).events.length, 0);
	assert.equal(parseQuestLogFiles([{ name, text }], []).totals.unknownEvents, 1);
});

test("a session switching characters assigns events by timestamp", () => {
	const marker = (h: number, mode: string) => `2026-12-27 ${h}:00:00.000|1.4|Info|application|Session mode: ${mode}`;
	const sessionModes = readSessionModes([marker(11, "Regular"), marker(12, "PvpSeason"), marker(13, "Pve")].join("\n"));
	const text = [11, 12, 13]
		.map(
			(h) =>
				`2026-12-27 ${h}:01:00.000|Info|push-notifications|Got notification | ChatMessageReceived\n{"message":{"type":12,"templateId":"quest successMessageText"}}`,
		)
		.join("\n");
	const result = parseQuestLogFiles([{ name: "push-notifications_000.log", text, sessionModes }], []);
	assert.equal(result.totals.pvpEvents, 1);
	assert.equal(result.totals.kordEvents, 1);
	assert.equal(result.totals.pveEvents, 1);
});
