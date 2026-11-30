"use client";

import { useState } from "react";

export function RemoteImage({
	src,
	alt,
	className,
	loading = "lazy",
}: {
	src: string;
	alt: string;
	className: string;
	loading?: "eager" | "lazy";
}) {
	const [failed, setFailed] = useState(false);
	if (failed) return null;
	return (
		// eslint-disable-next-line @next/next/no-img-element -- hotlinked on purpose; no optimizer copies
		<img
			src={src}
			alt={alt}
			className={className}
			loading={loading}
			decoding="async"
			referrerPolicy="no-referrer"
			onError={() => setFailed(true)}
		/>
	);
}
