import { LegendState } from '$lib/layout/legend/LegendState.svelte';
import { DisabledStyle } from '$lib/layout/legend/DisabledStyle';
import { resolveAccessor } from '$lib/utils/accessors';
import { merge } from '$lib/utils/merge';
import { SERIES_KEY } from '$lib/phases/transforms/TransformsPhase';
import { isInOrderedRange, resolveSegmentsForShape } from '$lib/plots/utils/segments';

import type { ProcessedChannel } from '$lib/types/phases';
import type { Area } from '$lib/types/plots/segments/config';
import type { AxisValue } from '$lib/types/layout/mapping';
import type { CellSegmentStyle } from '$lib/types/plots/segments/common';
import type { CellMarkerConfig } from '$lib/types/markers/common';
import type { HeatmapPlotState, HeatmapPlotEnv } from '$lib/types/plots/correlation/heatmap/state';
import type { AxisBasedMarkersConfig } from '$lib/types/markers/common';

/** A processed channel as a per-row function. */
function readChannel<TData>(channel: ProcessedChannel | undefined) {
	return resolveAccessor(channel as never) as (d: TData) => AxisValue;
}

/** One resolved-style bucket of cells - `opacity` is a second bucketing dimension alongside `styles`, quantized so the channel produces a bounded number of mark instances. */
type StyleGroup<TData> = { styles: CellSegmentStyle; opacity: number | undefined; data: TData[] };

const OPACITY_STEPS = 32;

/**
 * HeatmapPlot's "markers" phase: one `'cell'` marker per resolved-style
 * bucket - svelteplot's opacity/numeric scale machinery requires
 * `fillOpacity`/`strokeWidth` to be constant per mark instance, unlike
 * `fill`, which stays a per-row accessor.
 */
type CellLabel = Exclude<CellMarkerConfig['label'], unknown[] | undefined>;

export function buildMarks<TData extends Record<string, unknown>>(
	state: HeatmapPlotState<TData>,
	env: HeatmapPlotEnv
): AxisBasedMarkersConfig[] {
	const { segments, channels, resolveColor, resolveOpacity } = state;
	const { range } = env;
	const labels = state.valueLabels?.show ? state.valueLabels : undefined;
	const getColor = channels!.color.accessor;

	// The cells are the rows the "transforms" phase left, placed by its channels.
	const processed = state.processedData!;
	const rows = processed.data as TData[];
	const getX = readChannel<TData>(processed.channels.x);
	const getY = readChannel<TData>(processed.channels.y);

	/** The categories of an axis, in the order its bands run: the author's `domain`, else the order the cells list them. */
	const orderOf = (domain: unknown, get: (d: TData) => AxisValue) =>
		(Array.isArray(domain) ? domain : [...new Set(rows.map(get))]).map(String);
	const xOrder = orderOf(state.scales.x?.domain, getX);
	const yOrder = orderOf(state.scales.y?.domain, getY);

	/**
	 * What the plot's `segments` set on each cell, the shape it segments: a cell reads the key of its series, and an
	 * area covers it when its column and row fall in the area's ranges, in the order of the categories.
	 */
	const segStyleMap = (() => {
		const map = new Map<string, CellSegmentStyle>();
		for (const d of rows) {
			const key = `${String(getX(d))}::${String(getY(d))}`;
			if (map.has(key)) continue;
			const covers = (area: Area) =>
				isInOrderedRange(xOrder, area.x, String(getX(d))) &&
				isInOrderedRange(yOrder, area.y, String(getY(d)));
			map.set(
				key,
				Object.assign(
					{},
					...resolveSegmentsForShape(segments ?? {}, [String(d[SERIES_KEY])], covers).map(
						(segment) => segment.styles
					)
				)
			);
		}
		return map;
	})();

	function rangeFilteredStyle(base: CellSegmentStyle, value: number): CellSegmentStyle {
		if (range == null || LegendState.inRange(value, range)) return base;
		return { ...base, ...DisabledStyle.fill(range.disabledStyle) };
	}

	// `styles.area`, as the cell's series sets it: what every cell is drawn with, under its segments.
	function getCellStyle(d: TData): CellSegmentStyle {
		const base: CellSegmentStyle | undefined = state.segmentBase?.(String(d[SERIES_KEY]));
		return rangeFilteredStyle(
			merge(base ?? {}, segStyleMap.get(`${String(getX(d))}::${String(getY(d))}`)),
			Number(getColor(d))
		);
	}

	const styleGroups = (() => {
		const groups = new Map<string, StyleGroup<TData>>();
		for (const d of rows) {
			const styles = getCellStyle(d);
			const rawOpacity = resolveOpacity?.(d);
			const opacity =
				rawOpacity != null ? Math.round(rawOpacity * OPACITY_STEPS) / OPACITY_STEPS : undefined;
			const key = JSON.stringify({ styles, opacity });
			let group = groups.get(key);
			if (!group) {
				group = { styles, opacity, data: [] };
				groups.set(key, group);
			}
			group.data.push(d);
		}
		return [...groups.values()];
	})();

	const markers: CellMarkerConfig[] = styleGroups.map((group) => ({
		type: 'cell',
		data: group.data,
		x: getX,
		y: getY,
		styles: {
			fill: (d: TData) => group.styles.fill ?? resolveColor!(d),
			fillOpacity: group.styles.fillOpacity ?? group.opacity ?? 1,
			stroke: group.styles.stroke,
			strokeWidth: group.styles.strokeWidth ?? 0,
			strokeOpacity: group.styles.strokeOpacity,
			strokeDasharray: group.styles.strokeDasharray,
			borderRadius: group.styles.borderRadius,
			inset: 0.5
		},
		hover: 'style',
		// Each cell writes its own value, in the middle of it by default.
		label: labels?.label<CellLabel>(env, (d) => labels.text(d), {
			fill: 'currentColor',
			fontWeight: 600,
			labelled: state.labelled
		})
	}));

	return markers;
}
