"use client";

import { useRef, type ReactNode } from "react";
import { Content } from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";

export function QuestDetailDrawer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
	const trigger = useRef<HTMLElement | null>(null);
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogPortal>
				<DialogOverlay className="bg-shadow/40 backdrop-blur-none motion-reduce:animate-none" />
				<Content
					aria-describedby={undefined}
					onOpenAutoFocus={() => {
						trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
					}}
					onCloseAutoFocus={(event) => {
						event.preventDefault();
						trigger.current?.focus({ preventScroll: true });
					}}
					className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-highlight/15 bg-background shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-200 sm:max-w-[min(90vw,46rem)]"
				>
					<div className="flex h-11 shrink-0 items-center justify-between border-b border-highlight/10 bg-card pl-4">
						<DialogTitle className="text-sm">Quest details</DialogTitle>
						<DialogClose aria-label="Close quest details" className="grid size-11 place-items-center hover:text-brand">
							<X size={18} />
						</DialogClose>
					</div>
					{children}
				</Content>
			</DialogPortal>
		</Dialog>
	);
}
