import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

// Stable partitioning keeps a single edit from transferring an entire mode.
// Changing the partition scheme requires rebuilding the baseline first.
const BUCKETS = 128;
const digest = (value) => createHash("sha256").update(value).digest();
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function canonical(value, field) {
	if (Array.isArray(value)) {
		const entries = value.map((entry) => canonical(entry));
		if (
			[
				"requiredItems",
				"requiredQuestItems",
				"itemRequirements",
				"gameEditions",
				"types",
				"itemTypes",
				"conflictingItems",
				"conflictingCategories",
				"conflictingSlotIds",
			].includes(field)
		) {
			entries.sort((a, b) => compare(a?.itemId ?? a?.id ?? a, b?.itemId ?? b?.id ?? b));
		}
		return entries;
	}
	if (!value || typeof value !== "object") return value;
	return Object.fromEntries(
		Object.keys(value)
			.sort()
			.filter((key) => value[key] !== undefined)
			.map((key) => [key, canonical(value[key], key)]),
	);
}

export function changeBuckets(mode, data) {
	const buckets = Array.from({ length: BUCKETS }, () => []);
	const names = new Map(data.items.map((item) => [item.id, item.name]));
	for (const kind of ["items", "quests", "crafts", "barters", "stations", "traders", "skills", "maps"]) {
		for (const row of kind === "maps" ? (data.observations?.maps ?? []) : data[kind]) {
			const { id, ...fields } = row;
			if (kind === "items") {
				delete fields.marketPrice;
				delete fields.buyFromTrader;
			}
			const key = kind + "/" + id;
			const extra = kind === "maps" ? undefined : data.observations?.[kind]?.[id];
			const name = row.name ?? names.get(row.productItemId ?? row.offeredItemId) ?? id;
			const bucket = digest(key)[0] % BUCKETS;
			buckets[bucket].push([key, { name, fields: canonical({ ...extra, ...fields }) }]);
		}
	}
	return buckets.map((entries, bucket) => {
		const records = Object.fromEntries(entries.sort(([a], [b]) => compare(a, b)));
		const serialized = JSON.stringify(records);
		return { mode, bucket, serialized, digest: digest(serialized).toString("base64") };
	});
}

function differences(field, before, after, changes) {
	if (JSON.stringify(before) === JSON.stringify(after)) return;
	if (
		before &&
		after &&
		typeof before === "object" &&
		typeof after === "object" &&
		Array.isArray(before) === Array.isArray(after)
	) {
		// Compare stable references by identity. Inserting one ingredient or
		// objective must not appear to replace every entry after it.
		if (Array.isArray(before)) {
			for (const key of ["id", "itemId", "trader"]) {
				const entries = [...before, ...after];
				if (!entries.length || !entries.every((entry) => typeof entry?.[key] === "string")) continue;
				const left = new Map(before.map((entry) => [entry[key], entry]));
				const right = new Map(after.map((entry) => [entry[key], entry]));
				if (left.size !== before.length || right.size !== after.length) continue;
				for (const id of new Set([...left.keys(), ...right.keys()])) {
					const entry = right.get(id) ?? left.get(id);
					differences(
						field + " / " + (entry.description || entry.name || entry.itemId || id),
						left.get(id),
						right.get(id),
						changes,
					);
				}
				return;
			}
		}
		for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
			const entry = after[key] ?? before[key];
			const label = Array.isArray(before)
				? entry?.description || entry?.itemId || entry?.name || "#" + (Number(key) + 1)
				: key;
			differences(field + " / " + label, before[key], after[key], changes);
		}
		return;
	}
	changes.push({ field, before, after });
}

export function compareRecords(mode, previous, current) {
	const events = [];
	for (const key of new Set([...Object.keys(previous), ...Object.keys(current)])) {
		const old = previous[key],
			next = current[key];
		const changes = [];
		for (const field of new Set([...Object.keys(old?.fields ?? {}), ...Object.keys(next?.fields ?? {})])) {
			const before = old?.fields[field],
				after = next?.fields[field];
			// Keep both complete trade-ins when they change. Field paths are
			// relabelled for display and cannot reliably identify old ingredients.
			if (key.startsWith("barters/") && field === "requiredItems") {
				if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field, before, after });
			} else differences(field, before, after, changes);
		}
		if (old && next && !changes.length) continue;
		// Stock, unlocks and limits are context only, never standalone barter changes.
		if (
			old &&
			next &&
			key.startsWith("barters/") &&
			!changes.some(({ field }) => field === "requiredItems" || field === "offeredCount")
		)
			continue;
		const slash = key.indexOf("/");
		events.push({
			mode,
			kind: key.slice(0, slash),
			entity_id: key.slice(slash + 1),
			name: (next ?? old).name,
			action: !old ? "added" : !next ? "removed" : "modified",
			changes,
		});
	}
	return events;
}

export async function recordCatalogChanges(client, buckets, now, modesData) {
	const manifest = buckets.map(({ mode, bucket, digest }) => ({ mode, bucket, digest }));
	const { rows } = await client.query(
		`
		SELECT m.mode,m.bucket,b.payload FROM jsonb_to_recordset($1::jsonb) m(mode text,bucket int,digest text)
		LEFT JOIN catalog_change_baseline b USING(mode,bucket)
		WHERE m.digest IS DISTINCT FROM b.digest`,
		[JSON.stringify(manifest)],
	);
	if (!rows.length) return [];
	const byKey = new Map(buckets.map((b) => [b.mode + "/" + b.bucket, b]));
	const events = [];
	const updates = rows.map(({ mode, bucket, payload }) => {
		const current = byKey.get(mode + "/" + bucket);
		// First successful refresh establishes a silent baseline, including empty buckets.
		if (payload !== null) {
			const previous = JSON.parse(gunzipSync(Buffer.from(payload, "base64")).toString());
			events.push(...compareRecords(mode, previous, JSON.parse(current.serialized)));
		}
		return {
			mode,
			bucket,
			digest: current.digest,
			payload: gzipSync(current.serialized, { level: 1 }).toString("base64"),
		};
	});
	const lookups = new Map();
	for (const event of events) {
		if (!lookups.has(event.mode)) {
			const data = modesData[event.mode];
			lookups.set(
				event.mode,
				new Map(
					[...data.items, ...data.traders, ...data.quests, ...data.stations, ...data.skills].map((row) => [
						row.id,
						row.name,
					]),
				),
			);
		}
		const names = lookups.get(event.mode);
		for (const change of event.changes) {
			change.field = change.field
				.split(" / ")
				.map((key) => names.get(key) ?? key)
				.join(" / ");
			const references = new Set(JSON.stringify([change.before, change.after]).match(/[a-f0-9]{24}/g) ?? []);
			if (references.size)
				change.labels = Object.fromEntries(
					[...references].filter((id) => names.has(id)).map((id) => [id, names.get(id)]),
				);
		}
	}
	await client.query(
		`
		WITH saved AS (
			INSERT INTO catalog_change_baseline(mode,bucket,digest,payload)
			SELECT * FROM jsonb_to_recordset($1::jsonb) b(mode text,bucket int,digest text,payload text)
			ON CONFLICT(mode,bucket) DO UPDATE SET digest=excluded.digest,payload=excluded.payload
		)
		INSERT INTO catalog_changes(mode,detected_at,kind,entity_id,name,action,changes)
		SELECT mode,$2,kind,entity_id,name,action,changes FROM jsonb_to_recordset($3::jsonb)
			e(mode text,kind text,entity_id text,name text,action text,changes jsonb)
		ORDER BY mode,kind,name,entity_id`,
		[JSON.stringify(updates), now, JSON.stringify(events)],
	);
	return [...new Set(events.map((event) => event.mode))];
}
