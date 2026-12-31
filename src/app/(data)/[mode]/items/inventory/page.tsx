import { InventoryClientPage } from "@/features/items/inventory/InventoryClientPage";
import { readRouteGameMode, type ModeRouteParams } from "@/server/route-game-mode";

export default async function InventoryPage({ params }: { params: ModeRouteParams }) {
	const { dataMode } = await readRouteGameMode(params);
	return <InventoryClientPage dataMode={dataMode} />;
}
