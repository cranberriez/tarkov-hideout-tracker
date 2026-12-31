/** Catalog grid art uses about 63.5 pixels per cell, including borders. */
export function iconCells(icon: { width: number; height: number }) {
	return { columns: Math.max(1, Math.round(icon.width / 63.5)), rows: Math.max(1, Math.round(icon.height / 63.5)) };
}
