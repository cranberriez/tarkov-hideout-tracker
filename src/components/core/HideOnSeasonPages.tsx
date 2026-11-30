"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SEASONS_PATH } from "@/lib/cfg/seasons";

/** The season section has its own navbar and does not mount the tracker controls or modals. */
export function HideOnSeasonPages({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	return pathname === SEASONS_PATH || pathname.startsWith(`${SEASONS_PATH}/`) ? null : children;
}
