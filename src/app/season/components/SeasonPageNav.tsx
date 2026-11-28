"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, CornerRightUp } from "lucide-react";
import { MobileNavMenu } from "@/components/core/MobileNavMenu";
import { SEASONS, SEASONS_PATH, seasonPath } from "@/lib/cfg/seasons";
import { cn } from "@/lib/utils";
import { SEASON_MOBILE_SECTIONS, SEASON_TWO_LINKS } from "../season-links";

const tabClass =
	"px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function SeasonPageNav() {
	const pathname = usePathname();
	const isOverview = pathname === SEASONS_PATH;

	return (
		<header
			data-season-nav
			className="container mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-6 sm:px-6"
		>
			<div className="flex flex-wrap items-center gap-2">
				<Link
					href={SEASONS_PATH}
					aria-current={isOverview ? "page" : undefined}
					className="group flex items-center gap-2 rounded-md px-1.5 py-1"
				>
					<span className="relative size-6 shrink-0 group-hover:animate-spin">
						<Image src="/images/hideout/Hideout_icon.webp" alt="" fill sizes="24px" className="object-contain" />
					</span>
					<span className="text-sm font-bold tracking-wide">TARKOV HIDEOUT</span>
				</Link>
				{isOverview && (
					<Link
						href="/hideout"
						className={cn(
							tabClass,
							"hidden items-center gap-1.5 rounded-md bg-card text-muted-foreground hover:text-foreground md:inline-flex",
						)}
					>
						Back to tracker <CornerRightUp aria-hidden className="size-3.5" />
					</Link>
				)}
			</div>
			<div className="md:hidden">
				<MobileNavMenu sections={SEASON_MOBILE_SECTIONS} currentPage={pathname} LinkComponent={Link} />
			</div>
			<nav aria-label="Seasons" className="hidden flex-wrap items-center gap-2 md:flex">
				{SEASONS.map((season, index) => {
					const href = seasonPath(season.id);
					const currentPage = pathname === href;
					const selected = currentPage || pathname.startsWith(`${href}/`);
					const showMenu = season.id === "season-2";
					const link = (
						<Link
							key={season.id}
							href={href}
							aria-current={currentPage ? "page" : selected ? "location" : undefined}
							className={cn(
								tabClass,
								showMenu ? "rounded-l-full" : "rounded-full",
								selected ? "bg-surface-raised text-foreground" : "bg-card text-foreground/85 hover:text-foreground",
							)}
						>
							S{index + 1} {season.title.replace(/^Season \d+ /, "")}
						</Link>
					);
					return showMenu ? (
						<SeasonTwoMenu key={pathname} pathname={pathname} selected={selected}>
							{link}
						</SeasonTwoMenu>
					) : (
						link
					);
				})}
			</nav>
		</header>
	);
}

function SeasonTwoMenu({ children, pathname, selected }: { children: ReactNode; pathname: string; selected: boolean }) {
	const [mode, setMode] = useState<"hover" | "expanded" | null>(null);
	const root = useRef<HTMLDivElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const menuId = useId();
	const open = mode !== null;

	useEffect(() => {
		if (!open) return;
		function dismissOutside(event: PointerEvent) {
			if (event.target instanceof Node && !root.current?.contains(event.target)) setMode(null);
		}
		function dismissOnEscape(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			if (root.current?.contains(document.activeElement)) {
				event.preventDefault();
				trigger.current?.focus();
			}
			setMode(null);
		}
		document.addEventListener("pointerdown", dismissOutside);
		document.addEventListener("keydown", dismissOnEscape);
		return () => {
			document.removeEventListener("pointerdown", dismissOutside);
			document.removeEventListener("keydown", dismissOnEscape);
		};
	}, [open]);

	return (
		<div
			ref={root}
			className="relative inline-flex"
			onPointerEnter={(event) => {
				if (event.pointerType === "mouse") setMode((current) => current ?? "hover");
			}}
			onPointerLeave={(event) => {
				if (event.pointerType !== "mouse" || event.currentTarget.contains(document.activeElement)) return;
				setMode((current) => (current === "hover" ? null : current));
			}}
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) setMode(null);
			}}
		>
			{children}
			<button
				ref={trigger}
				type="button"
				aria-label="Season 2 links"
				aria-expanded={open}
				aria-controls={menuId}
				onClick={() => setMode((current) => (current === "expanded" ? null : "expanded"))}
				className={cn(
					tabClass,
					"rounded-r-full border-l border-border px-2 hover:text-foreground",
					open || selected || SEASON_TWO_LINKS.some(({ href }) => href === pathname)
						? "bg-surface-raised text-foreground"
						: "bg-card text-muted-foreground",
				)}
			>
				<ChevronDown aria-hidden className={cn("size-4 motion-safe:transition-transform", open && "rotate-180")} />
			</button>
			<div id={menuId} hidden={!open} className="absolute right-0 top-full z-50 min-w-44 pt-1">
				<ul className="space-y-0.5 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
					{SEASON_TWO_LINKS.map(({ label, href, icon: Icon }) => (
						<li key={href}>
							<Link
								href={href}
								aria-current={pathname === href ? "page" : undefined}
								onClick={() => setMode(null)}
								className={cn(
									"flex items-center gap-2 whitespace-nowrap rounded-sm px-2.5 py-2 text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring",
									pathname === href && "bg-accent text-accent-foreground",
								)}
							>
								<Icon aria-hidden className="size-4 shrink-0" /> {label}
							</Link>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}
