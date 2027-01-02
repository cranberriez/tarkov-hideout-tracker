import type { TarkovJsonGameMode } from "../game-mode";

export const RELEASE_NAME = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;
export const CATALOG_POINTER = "latest.json";

export function catalogKey(release: string, mode: TarkovJsonGameMode) {
	if (typeof release !== "string" || !RELEASE_NAME.test(release)) throw new Error("Invalid catalog release");
	return `releases/${release}/${mode}.json`;
}
