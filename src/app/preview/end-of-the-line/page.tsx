import type { Metadata } from "next";

export const metadata: Metadata = {
	title: "End of the Line Preview",
	alternates: { canonical: "/preview/end-of-the-line" },
};

export default function Page() {
	return (
		<main className="container mx-auto space-y-6 px-4 py-6 sm:px-6">
			<h1 className="text-2xl font-semibold">End of the Line</h1>
			<p className="text-sm text-muted-foreground">Screenshots and map details will be added here.</p>
		</main>
	);
}
