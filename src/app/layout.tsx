import { GlobalQuestDrawer } from "@/features/quests/GlobalQuestDrawer";
import type { Metadata, Viewport } from "next";
import { IS_INDEXABLE_DEPLOYMENT, SITE_URL } from "@/lib/seo";
import "./globals.css";
import { Navbar } from "@/components/core/Navbar";
import { SetupModal } from "../features/setup/SetupModal";
import { Analytics } from "@vercel/analytics/next";
import { SeasonCharacterBanner } from "@/features/seasons/SeasonCharacterBanner";
import { ActiveGameModeSync } from "@/components/core/ActiveGameModeSync";
import { HideOnSeasonPages } from "@/components/core/HideOnSeasonPages";
import { QuickAddModal } from "@/features/quick-add/QuickAddModal";
import { GlobalItemDetailModal } from "@/features/items/item-detail/GlobalItemDetailModal";
import { QueryProvider } from "@/lib/query/QueryProvider";
import { HoverPreviewProvider } from "@/components/ui/hover-preview-provider";
import { AppThemeSync } from "@/components/core/AppThemeSync";
import { APP_THEME_BOOT_SCRIPT } from "@/lib/cfg/app-preferences";
import { SiteRating } from "@/features/site-rating/SiteRating";
import { isSyncEnabled } from "@/server/sync-enabled";

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
};

// Build-time gate: reading the request host here would make every route dynamic and uncacheable.
export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	title: { default: "Tarkov Hideout Tracker", template: "%s · Tarkov Hideout Tracker" },
	description:
		"Track Escape from Tarkov hideout upgrades, quests, required items, and progress for PVP, PVE, and KORD.",
	robots: { index: IS_INDEXABLE_DEPLOYMENT, follow: true },
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		// The boot script sets data-theme before hydration.
		<html lang="en" suppressHydrationWarning>
			<head>
				<script dangerouslySetInnerHTML={{ __html: APP_THEME_BOOT_SCRIPT }} />
			</head>
			<body className="antialiased flex min-h-dvh flex-col">
				<QueryProvider>
					<HoverPreviewProvider>
						<AppThemeSync />
						{/* The /season section supplies its own lightweight navbar. */}
						<HideOnSeasonPages>
							<ActiveGameModeSync />
							<Navbar syncEnabled={isSyncEnabled()} />
							<SeasonCharacterBanner />
						</HideOnSeasonPages>
						<div className="page-content flex min-h-0 flex-1 flex-col">
							<div className="page-content-side" aria-hidden="true" />
							{children}
							<div className="page-content-side" aria-hidden="true" />
						</div>
						<HideOnSeasonPages>
							<SetupModal />
							<SiteRating />
							<QuickAddModal />
							<GlobalItemDetailModal />
							<GlobalQuestDrawer />
						</HideOnSeasonPages>
						<Analytics />
					</HoverPreviewProvider>
				</QueryProvider>
			</body>
		</html>
	);
}
