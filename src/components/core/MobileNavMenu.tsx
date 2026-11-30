"use client";

import { Fragment, type ComponentType, type ReactNode } from "react";
import { Menu, type LucideIcon } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { NavItem, NavMenu } from "./nav-config";

export type MobileNavSection = NavMenu & { trailingIcon?: LucideIcon };

export function isNavItemActive(currentPage: string, item: NavItem) {
	const path = item.href.split("?")[0];
	return currentPage === path || currentPage.startsWith(`${path}/`);
}

export function NavItemIcon({ item, size = 16 }: { item: NavItem; size?: number }) {
	const Icon = item.icon;
	return Icon ? <Icon aria-hidden size={size} /> : null;
}

export function NavItemBadge({ item }: { item: NavItem }) {
	if (!item.badge) return null;
	return (
		<span className="ml-auto rounded-sm border border-brand/40 bg-brand/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-brand">
			{item.badge}
		</span>
	);
}

export function MobileNavMenu({
	sections,
	currentPage,
	LinkComponent,
	highlighted = false,
	children,
}: {
	sections: readonly MobileNavSection[];
	currentPage: string;
	LinkComponent: ComponentType<{ href: string; className?: string; "aria-current"?: "page"; children?: ReactNode }>;
	highlighted?: boolean;
	children?: ReactNode;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={cn(
					"flex items-center gap-2 rounded p-2 text-muted-foreground transition-colors hover:text-foreground",
					highlighted && "bg-brand text-inverse",
				)}
				aria-label="Menu"
			>
				<Menu aria-hidden size={18} />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" sideOffset={8}>
				{sections.map((section, index) => {
					const TrailingIcon = section.trailingIcon;
					return (
						<Fragment key={section.href}>
							{index > 0 && <DropdownMenuSeparator />}
							<DropdownMenuItem
								asChild
								className={cn(
									"font-semibold",
									isNavItemActive(currentPage, section) && "bg-accent text-accent-foreground",
								)}
							>
								<LinkComponent
									href={section.href}
									className="flex w-full items-center gap-2"
									aria-current={currentPage === section.href ? "page" : undefined}
								>
									<NavItemIcon item={section} />
									{section.name}
									{TrailingIcon && <TrailingIcon aria-hidden className="ml-auto" size={16} />}
								</LinkComponent>
							</DropdownMenuItem>
							{section.children
								?.filter((item) => !item.disabled)
								.map((item) => (
									<DropdownMenuItem
										key={item.href}
										asChild
										className={cn("pl-6", currentPage === item.href && "bg-accent text-accent-foreground")}
									>
										<LinkComponent
											href={item.href}
											className="flex w-full items-center gap-2"
											aria-current={currentPage === item.href ? "page" : undefined}
										>
											<NavItemIcon item={item} />
											{item.name}
											<NavItemBadge item={item} />
										</LinkComponent>
									</DropdownMenuItem>
								))}
						</Fragment>
					);
				})}
				{children}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
