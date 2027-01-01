import assert from "node:assert/strict";
import test from "node:test";
import { modeHref, splitModePath, switchModeHref } from "../../lib/entity-routes";
import {
	questLinkDestination,
	questTabFromPath,
	getLegacyQuestHashId,
	isQuestWorkspaceUrl,
	questHref,
	questNotFoundIndexHref,
	selectedQuestIdFromPath,
} from "./quest-routes";

test("quest hrefs are mode-scoped, encode IDs and keep the development fixture query", () => {
	assert.equal(questHref("PVP", "5936d90786f7742b1420ba5b"), "/pvp/quests/5936d90786f7742b1420ba5b");
	assert.equal(questHref("KORD", "a/b"), "/untar/quests/a%2Fb");
	assert.equal(questHref("PVE", "dev-test-quest", "dev-test"), "/pve/quests/dev-test-quest?q=dev-test");
});

test("only mode-scoped paths get a mode prefix, and switching keeps the path and query", () => {
	assert.equal(modeHref("PVE", "/items?x=1"), "/pve/items?x=1");
	assert.equal(modeHref("PVE", "/settings"), "/settings");
	assert.deepEqual(splitModePath("/untar/hideout/stations/a"), { mode: "KORD", path: "/hideout/stations/a" });
	assert.deepEqual(splitModePath("/settings"), { mode: null, path: "/settings" });
	assert.equal(switchModeHref("/pvp/maps/customs", "?preset=documents", "PVE"), "/pve/maps/customs?preset=documents");
});

test("workspace URLs select quests per mode", () => {
	assert.equal(selectedQuestIdFromPath("/pve/quests/a%2Fb"), "a/b");
	assert.equal(selectedQuestIdFromPath("/pve/quests"), null);
	assert.equal(selectedQuestIdFromPath("/pve/items/abc"), null);
	assert.equal(isQuestWorkspaceUrl(new URL("https://x.test/pve/quests/abc?q=1"), "PVE"), true);
	assert.equal(isQuestWorkspaceUrl(new URL("https://x.test/pvp/quests/abc"), "PVE"), false);
	assert.equal(isQuestWorkspaceUrl(new URL("https://x.test/pve/quests/abc/extra"), "PVE"), false);
});

test("legacy quest fragments resolve to their quest ID", () => {
	assert.equal(getLegacyQuestHashId("#quest-abc"), "abc");
	assert.equal(getLegacyQuestHashId("#objectives"), null);
	assert.equal(getLegacyQuestHashId(""), null);
});

test("missing quest link works without a workspace and follows the route mode", () => {
	assert.equal(questNotFoundIndexHref("PVE"), "/pve/quests");
	assert.equal(questNotFoundIndexHref("PVP"), "/pvp/quests");
	assert.equal(questNotFoundIndexHref("PVE", "/pve/quests?view=board"), "/pve/quests?view=board");
});

test("workspace tabs are reserved across modes and never select a quest", () => {
	for (const mode of ["untar", "pvp", "pve"])
		for (const name of ["maps", "events", "board", "questlines"]) {
			const path = "/" + mode + "/quests/" + name + "/";
			assert.equal(questTabFromPath(path), name === "questlines" ? "lines" : name);
			assert.equal(selectedQuestIdFromPath(path), null);
		}
});

test("drawer selection respects the active mode, ordinary tabs and main workspace routing", () => {
	const origin = "https://tracker.test";
	const select = (href: string, workspace = false, drawer = true) =>
		questLinkDestination(new URL(href, origin), origin, "KORD", workspace, drawer);
	assert.deepEqual(select("/untar/quests/a%2Fb"), { kind: "drawer", id: "a/b" });
	assert.equal(select("/pve/quests/abc"), null);
	assert.equal(select("https://other.test/untar/quests/abc"), null);
	assert.equal(select("/untar/quests/maps"), null);
	assert.equal(select("/untar/quests"), null);
	assert.deepEqual(select("/untar/quests/abc?q=x", true, false), { kind: "workspace", href: "/untar/quests/abc?q=x" });
	assert.deepEqual(select("/untar/quests/abc", true, true), { kind: "drawer", id: "abc" });
});
