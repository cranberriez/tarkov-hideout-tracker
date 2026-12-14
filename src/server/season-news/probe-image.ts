import "server-only";

import { imageUrl } from "./schemas";

const MAX_PROBE_BYTES = 2 * 1024 * 1024;
const PROBE_TIMEOUT_MS = 10_000;

/** Reads pixel size from the header of a JPEG, PNG, GIF or WebP; null when the bytes are none of those. */
export function imageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
	if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(1, 3) === "PNG") {
		return { width: view.getUint32(16), height: view.getUint32(20) };
	}
	if (bytes.length >= 10 && ascii(0, 3) === "GIF") {
		return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
	}
	if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
		const kind = ascii(12, 4);
		if (kind === "VP8X") return { width: 1 + (view.getUint32(24, true) & 0xffffff), height: 1 + (view.getUint32(26, true) >>> 8) };
		if (kind === "VP8L") {
			const bits = view.getUint32(21, true);
			return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
		}
		if (kind === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
		return null;
	}
	if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
		let offset = 2;
		while (offset + 9 < bytes.length) {
			if (bytes[offset] !== 0xff) {
				offset += 1;
				continue;
			}
			const marker = bytes[offset + 1];
			if (marker === 0xff) {
				offset += 1;
				continue;
			}
			if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
				offset += 2;
				continue;
			}
			const length = view.getUint16(offset + 2);
			// SOF0-SOF15 except DHT (c4), JPG (c8) and DAC (cc) carry the frame size.
			if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
				return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
			}
			offset += 2 + length;
		}
	}
	return null;
}

/**
 * Fetches an allowlisted image URL and returns its size. The host is checked here again (not only by the
 * body schema), redirects are refused so the request cannot leave the allowlist, and only the first
 * 2 MB are read. Returns null when the image cannot be fetched or measured; the caller reports it.
 */
export async function probeImageSize(url: string): Promise<{ width: number; height: number } | null> {
	if (!imageUrl.safeParse(url).success) return null;
	try {
		const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
		if (!response.ok || !response.body) return null;
		// One growing buffer (doubling), so parsing after each chunk never re-joins everything read so far.
		let buffer = new Uint8Array(64 * 1024);
		let total = 0;
		const reader = response.body.getReader();
		while (total < MAX_PROBE_BYTES) {
			const { done, value } = await reader.read();
			if (done) break;
			while (total + value.length > buffer.length) {
				const grown = new Uint8Array(buffer.length * 2);
				grown.set(buffer.subarray(0, total));
				buffer = grown;
			}
			buffer.set(value, total);
			total += value.length;
			const size = imageDimensions(buffer.subarray(0, total));
			if (size && size.width > 0 && size.height > 0) {
				await reader.cancel();
				return size;
			}
		}
		await reader.cancel();
		return null;
	} catch {
		return null;
	}
}
