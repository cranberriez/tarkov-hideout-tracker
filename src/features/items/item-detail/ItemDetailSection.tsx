import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { SectionLabel } from "@/components/ui/detail-section";

interface ItemDetailSectionProps {
	title: string;
	icon?: LucideIcon;
	aside?: ReactNode;
	children: ReactNode;
	className?: string;
}

export function ItemDetailSection({ title, icon: Icon, aside, children, className }: ItemDetailSectionProps) {
	return (
		<section className={className}>
			<div className="mb-2 flex items-center justify-between gap-2">
				<SectionLabel
					as="h3"
					className={
						Icon
							? "mb-0 flex shrink-0 items-center gap-2 text-[13px] leading-5 tracking-[0.08em] text-foreground"
							: "mb-0 text-[11px] tracking-[0.12em] text-muted-foreground"
					}
				>
					{Icon && <Icon size={16} aria-hidden="true" className="text-brand-hover" />}
					{title}
				</SectionLabel>
				{aside}
			</div>
			{children}
		</section>
	);
}
