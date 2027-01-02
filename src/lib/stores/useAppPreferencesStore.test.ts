import assert from "node:assert/strict";
import test from "node:test";
import { APP_PREFERENCES_STORAGE_KEY } from "../cfg/app-preferences";

test("older preferences default to split quests and retain both layout choices", async (t) => {
	const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
	t.after(() => {
		if (previous) Object.defineProperty(globalThis, "localStorage", previous);
		else Reflect.deleteProperty(globalThis, "localStorage");
	});
	const existing = { theme: "dim", hoverCards: false, uploaderIntroSeen: true };
	let stored = JSON.stringify({ version: 1, state: existing });
	Object.defineProperty(globalThis, "localStorage", {
		configurable: true,
		value: {
			getItem: (key: string) => (key === APP_PREFERENCES_STORAGE_KEY ? stored : null),
			setItem(key: string, value: string) {
				assert.equal(key, APP_PREFERENCES_STORAGE_KEY);
				stored = value;
			},
		},
	});
	const { useAppPreferencesStore: store } = await import("./useAppPreferencesStore");
	const { questList } = store.getState();
	assert.equal(questList.density, "standard");
	assert.equal(store.getState().questSplitView, true);
	for (const questSplitView of [false, true]) {
		store.getState().setQuestSplitView(questSplitView);
		assert.deepEqual(JSON.parse(stored), { version: 1, state: { ...existing, questSplitView, questList } });
		const saved = stored;
		store.getState().setQuestSplitView(!questSplitView);
		stored = saved;
		await store.persist.rehydrate();
		assert.equal(store.getState().questSplitView, questSplitView);
	}
	const settings = {
		...questList,
		density: "compact" as const,
		raidSize: 0.45,
		detailSize: 0.75,
		raidLayout: "hidden" as const,
		essential: "only" as const,
		groupByTrader: false,
		sidebarLabels: true,
	};
	store.getState().setQuestList(settings);
	const saved = stored;
	store.getState().setQuestList(questList);
	stored = saved;
	await store.persist.rehydrate();
	assert.deepEqual(store.getState().questList, settings);
	store.getState().setQuestList({ detailSize: 0 });
	await store.persist.rehydrate();
	assert.deepEqual(store.getState().questList, { ...settings, detailSize: 0 });
	stored = JSON.stringify({
		version: 1,
		state: {
			...existing,
			questList: { essential: "bad", density: 3, raidSize: 2, detailSize: -1, raidLayout: "bad", groupByMap: "yes" },
		},
	});
	await store.persist.rehydrate();
	assert.deepEqual(store.getState().questList, questList);
});
