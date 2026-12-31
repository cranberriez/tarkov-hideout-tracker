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
	assert.equal(store.getState().questSplitView, true);
	for (const questSplitView of [false, true]) {
		store.getState().setQuestSplitView(questSplitView);
		assert.deepEqual(JSON.parse(stored), { version: 1, state: { ...existing, questSplitView } });
		const saved = stored;
		store.getState().setQuestSplitView(!questSplitView);
		stored = saved;
		await store.persist.rehydrate();
		assert.equal(store.getState().questSplitView, questSplitView);
	}
});
