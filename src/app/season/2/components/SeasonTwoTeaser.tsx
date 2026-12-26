import { ArrowDown } from "lucide-react";
import { SEASONS } from "@/lib/cfg/seasons";
import { RemoteImage } from "../../components/RemoteImage";
import { SeasonBannerTitle, SeasonBannerTransition } from "../../components/SeasonBanner";
import { SeasonLaunchDate } from "../../components/SeasonLaunchDate";
import { SeasonTwoGallery } from "./SeasonTwoGallery";

const STATEMENT =
	"Uncover the truth behind the UN mission in Tarkov - where diplomatic mandates conceal private agendas, alliances are built on silence, and every intervention comes at a price. Trace the decisions that led to the crisis, and discover who stands to gain from its aftermath. Everything is connected. The official record tells one story. What it leaves out tells another.";

export function SeasonTwoTeaser() {
	const season = SEASONS[1];

	return (
		<SeasonBannerTransition seasonId="season-2">
			<section
				aria-labelledby="untar-control-heading"
				className="grid overflow-hidden bg-untar-surface text-untar-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
			>
				<div className="flex flex-col gap-3 p-5">
					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-sm bg-untar px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-untar-surface">
							Season 2
						</span>
						<span className="text-sm text-untar-ink/75">
							<SeasonLaunchDate season={season} />
						</span>
						<a
							href="#release-changes"
							className="inline-flex items-center gap-1 rounded-sm bg-untar-ink/10 px-2 py-1 text-xs font-semibold hover:underline focus-visible:outline-2"
						>
							Modifiers updated for release <ArrowDown aria-hidden className="size-3.5" />
						</a>
					</div>
					<SeasonBannerTitle seasonId="season-2" as="h1" id="untar-control-heading" />
					<blockquote className="space-y-1 text-sm leading-6 text-untar-ink/85">
						<p>{STATEMENT}</p>
						<footer className="text-xs text-untar-ink/60">— Nikita Buyanov</footer>
					</blockquote>
					<SeasonTwoGallery />
				</div>
				<RemoteImage
					src={season.bannerUrl}
					alt="UNTAR Control key art"
					loading="eager"
					className="season-banner-art size-full max-h-80 object-cover lg:max-h-none"
				/>
			</section>
		</SeasonBannerTransition>
	);
}
