import type { ReactNode } from "react";
import { SectionLabel } from "@/components/ui/detail-section";

interface ItemDetailSectionProps {
	title: string;
	aside?: ReactNode;
	children: ReactNode;
	className?: string;
}

export function ItemDetailSection({ title, aside, children, className }: ItemDetailSectionProps) {
	return (
		<section className={className}>
			<div className="mb-2 flex items-center justify-between gap-2">
				<SectionLabel as="h3" className="mb-0 text-[11px] tracking-[0.12em] text-muted-foreground">
					{title}
				</SectionLabel>
				{aside}
			</div>
			{children}
		</section>
	);
}
