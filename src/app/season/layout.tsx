import type { ReactNode } from "react";
import { SeasonPageNav } from "./components/SeasonPageNav";

export default function SeasonLayout({ children }: { children: ReactNode }) {
	return (
		<div className="min-w-0 flex-1">
			<SeasonPageNav />
			{children}
		</div>
	);
}
