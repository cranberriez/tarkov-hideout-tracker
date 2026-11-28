"use client";

import Image from "next/image";
import { Calendar, ChevronDown, Menu, MessageSquare, Newspaper, Plus, RefreshCw, Search, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { SearchPalette } from "@/features/search/SearchPalette";
import { questHref, stationHref } from "@/lib/entity-routes";
import { useModeRoute } from "@/lib/useModeRoute";
import { isDev } from "@/lib/is-dev";
import { SEASONS_PATH } from "@/lib/cfg/seasons";
import { FEEDBACK_FORM_URL } from "@/lib/cfg/support-links";
import { toTarkovJsonGameMode } from "@/lib/game-mode";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useUIStore } from "@/lib/stores/useUIStore";
import { cn } from "@/lib/utils";
import { HideoutStationsNav } from "./HideoutStationsNav";
import { ModeLink } from "./ModeLink";
import { battlePassNavItem, devNavItem, gamesNavItem, navMenus, type NavItem, type NavMenu } from "./nav-config";
import { PlayerProfileMenu } from "./PlayerProfileMenu";
import { SyncStatusPill } from "./SyncStatusPill";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";

export function Navbar({ syncEnabled }: { syncEnabled: boolean }) {
	const gameMode = useUserStore((state) => state.gameMode);
	const profileScope = useProfileStorageScope(gameMode);
	return <NavbarContent key={profileScope} syncEnabled={syncEnabled} />;
}

function NavbarContent({ syncEnabled }: { syncEnabled: boolean }) {
	const gameMode = useUserStore((state) => state.gameMode);
	const [searchOpen, setSearchOpen] = useState(false);
	const searchTrigger = useRef<HTMLElement | null>(null);
	const router = useRouter();
	const openItemDetail = useUIStore((state) => state.openItemDetail);
	// Mode-less path (`/hideout`), compared against the mode-less nav config.
	const { mode: routeMode, path: currentPage } = useModeRoute();
	// Search would reveal item values mid-game.
	const searchBlocked = currentPage.startsWith("/games/");
	/** Restarts the denied shake on each blocked attempt; 0 when idle. */
	const [searchDenied, setSearchDenied] = useState(0);
	const deniedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const denySearch = useCallback(() => {
		setSearchDenied((count) => count + 1);
		clearTimeout(deniedTimer.current);
		deniedTimer.current = setTimeout(() => setSearchDenied(0), 450);
	}, []);
	useEffect(() => () => clearTimeout(deniedTimer.current), []);
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.repeat) {
				if (searchBlocked) {
					event.preventDefault();
					denySearch();
					return;
				}
				// Do not place the palette on top of another modal workflow.
				if (document.querySelector('[role="dialog"]') && !searchOpen) return;
				event.preventDefault();
				if (!searchOpen) searchTrigger.current = document.activeElement as HTMLElement;
				setSearchOpen((open) => !open);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [searchOpen, searchBlocked, denySearch]);
	const searchButton = (
		<button
			type="button"
			aria-label={searchBlocked ? "Search is unavailable while playing" : "Search items, quests and stations"}
			title={searchBlocked ? "Search is unavailable while playing" : "Search items, quests and stations (Ctrl/⌘ K)"}
			aria-haspopup="dialog"
			aria-expanded={searchOpen}
			aria-disabled={searchBlocked || undefined}
			onClick={(event) => {
				if (searchBlocked) return denySearch();
				searchTrigger.current = event.currentTarget;
				setSearchOpen(true);
			}}
			className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
		>
			<span
				key={searchDenied}
				className={cn(
					"flex",
					searchDenied > 0 && "animate-[search-denied_0.4s_ease-in-out] text-danger motion-reduce:animate-none",
				)}
			>
				<Search size={20} />
			</span>
		</button>
	);
	const setSetupOpen = useUserStore((state) => state.setSetupOpen);
	// Hidden until saved state loads, so returning players never see it flash in and out.
	const hydrated = useUserStoreHydrated();
	const hasCompletedSetup = useUserStore((state) => state.hasCompletedSetup);
	const showSetup = hydrated && !hasCompletedSetup;
	const isQuickAddOpen = useUIStore((state) => state.isQuickAddOpen);
	const setQuickAddOpen = useUIStore((state) => state.setQuickAddOpen);
	const isMainNavHidden = useUIStore((state) => state.isMainNavHidden);
	const isSecondaryRoute =
		currentPage === SEASONS_PATH ||
		currentPage === "/battle-pass" ||
		currentPage === "/sync" ||
		currentPage === "/settings" ||
		currentPage === "/news" ||
		currentPage === "/dev" ||
		currentPage === "/games" ||
		currentPage.startsWith("/games/");

	const hidesNav = ["/quests", "/maps"].some((root) => currentPage === root || currentPage.startsWith(`${root}/`));
	if (hidesNav && isMainNavHidden) return null;

	return (
		<>
			<nav data-main-nav className="border-b bg-card">
				<div className="container mx-auto px-3 py-3 sm:px-6 sm:py-4">
					<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
						<div className="flex items-center justify-between gap-2 sm:gap-3">
							<NavLink href="/hideout" className="min-w-0 shrink-0">
								<div className="group flex min-w-0 items-center gap-3">
									<div className="relative h-8 w-8 shrink-0 group-hover:animate-spin">
										<Image
											src="/images/hideout/Hideout_icon.webp"
											alt="Tarkov Hideout Icon"
											fill
											sizes="32px"
											className="object-contain"
											loading="eager"
										/>
									</div>
									<div className="hidden min-w-0 flex-col leading-none lg:flex">
										<span className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg sm:tracking-wide">
											TARKOV HIDEOUT
										</span>
									</div>
								</div>
							</NavLink>

							<div className="flex items-center gap-1 sm:gap-2 lg:hidden">
								<button
									onClick={() => setQuickAddOpen(true)}
									className={cn(
										"flex items-center gap-2 rounded px-2 py-2 text-xs font-semibold uppercase tracking-wide transition-colors",
										isQuickAddOpen ? "bg-foreground/80 text-card" : "bg-brand text-inverse hover:bg-brand-hover",
									)}
								>
									<Plus size={15} />
									<span className="hidden sm:inline">Add</span>
								</button>

								<PlayerProfileMenu />

								{syncEnabled && <SyncStatusPill />}

								{showSetup && (
									<div className="hidden sm:block">
										<SetupButton onClick={() => setSetupOpen(true)} compact />
									</div>
								)}

								<DropdownMenu>
									<DropdownMenuTrigger
										className={cn(
											"flex items-center gap-2 rounded p-2 text-muted-foreground transition-colors hover:text-foreground",
											isSecondaryRoute && "bg-brand text-inverse",
										)}
										aria-label="Menu"
									>
										<Menu size={18} />
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" sideOffset={8}>
										{navMenus.map((menu, index) => (
											<MobileNavSection key={menu.name} menu={menu} currentPage={currentPage} separated={index > 0} />
										))}
										<DropdownMenuSeparator />
										<SecondaryMenuItems
											currentPage={currentPage}
											onSetup={() => setSetupOpen(true)}
											syncEnabled={syncEnabled}
										/>
									</DropdownMenuContent>
								</DropdownMenu>
								{searchButton}
							</div>
						</div>

						<div className="hidden flex-wrap items-center gap-4 text-sm font-medium text-muted-foreground lg:flex">
							<button
								onClick={() => setQuickAddOpen(true)}
								className={cn(
									"flex items-center gap-2 rounded px-3 py-2.5 transition-colors",
									isQuickAddOpen ? "bg-foreground/80 text-card" : "bg-brand text-inverse hover:bg-brand-hover",
								)}
							>
								<Plus size={16} />
							</button>

							{navMenus.map((menu) => (
								<DesktopNavMenu key={menu.name} menu={menu} currentPage={currentPage} />
							))}

							<PlayerProfileMenu />

							{syncEnabled && <SyncStatusPill />}

							{showSetup && <SetupButton onClick={() => setSetupOpen(true)} />}

							<DropdownMenu>
								<DropdownMenuTrigger
									className={cn(
										"flex items-center gap-2 rounded p-2 transition-colors",
										isSecondaryRoute ? "bg-brand text-inverse" : "hover:text-foreground",
									)}
									aria-label="Menu"
								>
									<Menu size={18} />
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" sideOffset={8}>
									<SecondaryMenuItems
										currentPage={currentPage}
										onSetup={() => setSetupOpen(true)}
										syncEnabled={syncEnabled}
									/>
								</DropdownMenuContent>
							</DropdownMenu>
							{searchButton}
						</div>
					</div>
				</div>
			</nav>
			{searchOpen && (
				<SearchPalette
					mode={toTarkovJsonGameMode(gameMode)}
					onClose={() => setSearchOpen(false)}
					restoreFocus={() => searchTrigger.current?.focus()}
					onSelect={(result) => {
						setSearchOpen(false);
						if (result.kind === "item") openItemDetail(result.item);
						else if (result.kind === "quest") {
							const href = questHref(routeMode, result.id);
							// Inside the quest workspace, select in place (see QuestWorkspace) instead of a route fetch.
							if (currentPage === "/quests" || currentPage.startsWith("/quests/"))
								window.history.pushState(null, "", href);
							else router.push(href, { scroll: false });
						} else router.push(stationHref(routeMode, result.id));
					}}
				/>
			)}
		</>
	);
}

/** Reset prefetch intent whenever the resolved destination changes. */
function NavLink(props: ComponentProps<typeof ModeLink>) {
	const { href } = useModeRoute();
	return <IntentNavLink key={href(props.href)} {...props} />;
}

function IntentNavLink({ onMouseEnter, onFocus, ...props }: ComponentProps<typeof ModeLink>) {
	const [active, setActive] = useState(false);
	return (
		<ModeLink
			{...props}
			prefetch={active ? null : false}
			onMouseEnter={(event) => {
				setActive(true);
				onMouseEnter?.(event);
			}}
			onFocus={(event) => {
				setActive(true);
				onFocus?.(event);
			}}
		/>
	);
}

function isNavItemActive(currentPage: string, item: NavItem) {
	return currentPage === item.href.split("?")[0] || currentPage.startsWith(`${item.href.split("?")[0]}/`);
}

function isNavMenuActive(currentPage: string, menu: NavMenu) {
	return isNavItemActive(currentPage, menu);
}

function NavItemIcon({ item, size = 16 }: { item: NavItem; size?: number }) {
	const Icon = item.icon;
	return Icon ? <Icon size={size} /> : null;
}

function NavItemBadge({ item }: { item: NavItem }) {
	if (!item.badge) return null;
	return (
		<span className="ml-auto rounded-sm border border-brand/40 bg-brand/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-brand">
			{item.badge}
		</span>
	);
}

function DesktopNavMenu({ menu, currentPage }: { menu: NavMenu; currentPage: string }) {
	const visibleChildren = menu.children?.filter((item) => !item.disabled) ?? [];
	const hasChildren = visibleChildren.length > 0 || !!menu.panel;
	const isActive = isNavMenuActive(currentPage, menu);

	return (
		<div className="group/nav-menu relative">
			<NavLink
				href={menu.href}
				aria-haspopup={hasChildren ? "menu" : undefined}
				className={cn(
					"flex items-center gap-2 rounded px-3 py-2 transition-colors",
					isActive ? "bg-brand text-inverse" : "hover:text-foreground",
				)}
			>
				<NavItemIcon item={menu} />
				{menu.name}
				{hasChildren && <ChevronDown size={14} className="opacity-60" />}
			</NavLink>

			{hasChildren && (
				<div
					role="menu"
					aria-label={`${menu.name} pages`}
					className={cn(
						"pointer-events-none invisible absolute left-0 top-full z-50 pt-2 opacity-0 transition-[opacity,visibility] duration-150 group-hover/nav-menu:pointer-events-auto group-hover/nav-menu:visible group-hover/nav-menu:opacity-100 group-focus-within/nav-menu:pointer-events-auto group-focus-within/nav-menu:visible group-focus-within/nav-menu:opacity-100",
						menu.panel ? "w-md" : "w-56",
					)}
				>
					<div className="rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
						{visibleChildren.map((item) => (
							<NavLink
								key={item.href}
								href={item.href}
								role="menuitem"
								className={cn(
									"flex items-center gap-2 rounded-sm px-2 py-2 text-sm outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
									currentPage === item.href && "bg-accent text-accent-foreground",
								)}
							>
								<NavItemIcon item={item} />
								{item.name}
								<NavItemBadge item={item} />
							</NavLink>
						))}
						{menu.panel === "hideout-stations" && (
							<>
								{visibleChildren.length > 0 && <div className="-mx-1 my-1 h-px bg-border" />}
								<HideoutStationsNav currentPage={currentPage} />
							</>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

function MobileNavSection({
	menu,
	currentPage,
	separated,
}: {
	menu: NavMenu;
	currentPage: string;
	separated: boolean;
}) {
	const visibleChildren = menu.children?.filter((item) => !item.disabled) ?? [];

	return (
		<>
			{separated && <DropdownMenuSeparator />}
			<DropdownMenuItem
				asChild
				className={cn("font-semibold", isNavMenuActive(currentPage, menu) && "bg-accent text-accent-foreground")}
			>
				<NavLink href={menu.href} className="flex w-full items-center gap-2">
					<NavItemIcon item={menu} />
					{menu.name}
				</NavLink>
			</DropdownMenuItem>
			{visibleChildren.map((item) => (
				<DropdownMenuItem
					key={item.href}
					asChild
					className={cn("pl-6", currentPage === item.href && "bg-accent text-accent-foreground")}
				>
					<NavLink href={item.href} className="flex w-full items-center gap-2">
						<NavItemIcon item={item} />
						{item.name}
						<NavItemBadge item={item} />
					</NavLink>
				</DropdownMenuItem>
			))}
		</>
	);
}

function SecondaryMenuItems({
	currentPage,
	onSetup,
	syncEnabled,
}: {
	currentPage: string;
	onSetup: () => void;
	syncEnabled: boolean;
}) {
	const renderLink = (item: NavItem) => (
		<DropdownMenuItem
			key={item.href}
			asChild
			className={cn(isNavItemActive(currentPage, item) && "bg-accent text-accent-foreground")}
		>
			<NavLink href={item.href} className="flex w-full items-center gap-2">
				<NavItemIcon item={item} />
				{item.name}
			</NavLink>
		</DropdownMenuItem>
	);

	return (
		<>
			{renderLink({ name: "Seasons", href: SEASONS_PATH, icon: Calendar })}
			{renderLink(battlePassNavItem)}
			{renderLink(gamesNavItem)}
			<DropdownMenuSeparator />
			{renderLink({ name: "News", href: "/news", icon: Newspaper })}
			<DropdownMenuSeparator />
			{renderLink({ name: "Settings", href: "/settings", icon: Settings2 })}
			<DropdownMenuItem onSelect={onSetup} className="flex items-center gap-2">
				<Settings2 size={16} />
				Setup
			</DropdownMenuItem>
			{syncEnabled && renderLink({ name: "Sync", href: "/sync", icon: RefreshCw })}
			{FEEDBACK_FORM_URL && (
				<DropdownMenuItem asChild>
					<a
						href={FEEDBACK_FORM_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="flex w-full items-center gap-2"
					>
						<MessageSquare size={16} />
						Feedback
					</a>
				</DropdownMenuItem>
			)}
			{isDev && (
				<>
					<DropdownMenuSeparator />
					{renderLink(devNavItem)}
				</>
			)}
		</>
	);
}

function SetupButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"flex h-10 items-center justify-center gap-2 rounded border border-brand/60 bg-brand/10 font-semibold uppercase tracking-wide text-brand shadow-[0_0_18px_color-mix(in_oklab,_var(--brand)_12%,_transparent)] transition-all hover:border-brand hover:bg-brand hover:text-inverse",
				compact ? "px-2 text-[11px]" : "px-3 text-xs",
			)}
		>
			<Settings2 size={compact ? 14 : 15} />
			Setup
		</button>
	);
}
