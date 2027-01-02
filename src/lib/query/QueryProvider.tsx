"use client";

import dynamic from "next/dynamic";
import { localPreview } from "../catalog/preview";
import { useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "./client";
import { GameDataScopeLifecycle, useUserStoreHydrated } from "./game-data";

const CatalogStatus = dynamic(() => import("../catalog/CatalogStatus"), { ssr: false });
function PreviewStatus() {
	const ready = useUserStoreHydrated();
	return ready && localPreview ? <CatalogStatus /> : null;
}
export function QueryProvider({ children }: { children: ReactNode }) {
	const [client] = useState(createQueryClient);
	return (
		<QueryClientProvider client={client}>
			<GameDataScopeLifecycle />
			{children}
			<PreviewStatus />
		</QueryClientProvider>
	);
}
