<script lang="ts">
	import { usePlot } from '$lib/layout/plot/usePlot';
	import { getConfiguration } from '$lib/configuration/config.svelte';
	import { MarkerEvents } from '$lib/markers/utils/MarkerEvents';
	import { RowStyle } from '$lib/markers/utils/RowStyle';
	import { MarkerChannels } from '$lib/markers/utils/MarkerChannels';
	import { RibbonPath, type RibbonEnd } from '$lib/markers/ribbon/RibbonPath';
	import { resolveAccessor } from '$lib/utils/accessors';
	import { Paint } from '$lib/markers/utils/Paint';
	import GradientDefs from '$lib/markers/utils/GradientDefs.svelte';
	import type { RibbonMarkerConfig } from '$lib/types/markers/common';

	/**
	 * Renders one `'ribbon'` marker: a band per row from `x1` to `x2` on the plot's own scales. On a band axis a
	 * ribbon leaves from the far edge of its start's band and arrives at the near edge of its end's. Its `color` and
	 * `opacity` channels win over the fill and fill opacity of its `styles`, as a `rect`'s do, but for a gradient
	 * (`Paint`), which takes the channel's color where a stop has none of its own.
	 */
	let { marker }: { marker: RibbonMarkerConfig } = $props();
	const cfg = $derived(getConfiguration());
	const events = MarkerEvents.use(() => marker);
	const plot = usePlot().svelteplot;
	const id = $props.id();

	type Row = Record<string, unknown>;
	const rows = $derived((marker.data ?? []) as Row[]);
	const styles = $derived({ ...cfg.ribbon, ...marker.styles });
	const curvature = $derived(marker.curvature ?? cfg.ribbon.curvature);
	const channelFill = $derived(MarkerChannels.buildFill(rows, marker.color, marker.scales, cfg));
	const channelOpacity = $derived(
		MarkerChannels.buildOpacity(rows, marker.opacity, marker.scales, cfg)
	);

	/** A channel of a row: a field key (a transform's are symbols), a function of the row, or a literal (a number, a date). */
	const read = (channel: unknown): ((row: Row) => unknown) | undefined =>
		channel === undefined
			? undefined
			: typeof channel === 'string' || typeof channel === 'symbol' || typeof channel === 'function'
				? (resolveAccessor(channel as never) as (row: Row) => unknown)
				: () => channel;
	const getX1 = $derived(read(marker.x1));
	const getX2 = $derived(read(marker.x2));
	const getY1 = $derived(read(marker.y1));
	const getY2 = $derived(read(marker.y2));
	const getY3 = $derived(read(marker.y3) ?? getY1);
	const getY4 = $derived(read(marker.y4) ?? getY2);
	const getX3 = $derived(read(marker.x3) ?? getX1);
	const getX4 = $derived(read(marker.x4) ?? getX2);
	const vertical = $derived(marker.orientation === 'vertical');

	/** A number of `styles` for the row: a value, the field of the rows it names, or a function of the row. */
	const numberOf = (style: unknown, row: Row, index: number): number | undefined => {
		const value = RowStyle.field(style as never) as unknown;
		const own =
			typeof value === 'function' ? (value as (r: Row, i: number) => unknown)(row, index) : value;
		return own == null ? undefined : Number(own);
	};
	/** A color of `styles` for the row: a value, the field of the rows it names, or a function of the row. */
	const colorOf = (style: unknown, row: Row, index: number) =>
		typeof style === 'function'
			? (style as (r: Row, i: number) => string)(row, index)
			: RowStyle.colorOf(style, rows)?.(row);

	const fill = $derived(Paint.of(rows, styles.fill, channelFill, `${id}-fill`));
	const stroke = $derived(Paint.of(rows, styles.stroke, undefined, `${id}-stroke`));

	/** Where `value` sits along the flow: the far edge of its band at the start, the near edge at the end. */
	const along = (value: unknown, side: 'start' | 'end') => {
		const scale = vertical ? plot.scales.y : plot.scales.x;
		const at = Number(scale.fn(value as never));
		return scale.type === 'band' && side === 'start' ? at + scale.fn.bandwidth() : at;
	};
	const across = (value: unknown) =>
		Number((vertical ? plot.scales.x : plot.scales.y).fn(value as never));

	/** A row's ribbon as a path, or `undefined` when one of its ends is off the scales. */
	function pathOf(row: Row, index: number): string | undefined {
		const [leave, arrive] = vertical ? [getY1, getY2] : [getX1, getX2];
		const [leaveFrom, leaveTo, arriveFrom, arriveTo] = vertical
			? [getX1, getX2, getX3, getX4]
			: [getY1, getY2, getY3, getY4];
		if (!leave || !arrive || !leaveFrom || !leaveTo || !arriveFrom || !arriveTo) return undefined;
		const inset = numberOf(styles.inset, row, index) ?? 0;
		const start: RibbonEnd = {
			at: along(leave(row), 'start') + (numberOf(styles.insetStart, row, index) ?? inset),
			from: across(leaveFrom(row)),
			to: across(leaveTo(row))
		};
		const end: RibbonEnd = {
			at: along(arrive(row), 'end') - (numberOf(styles.insetEnd, row, index) ?? inset),
			from: across(arriveFrom(row)),
			to: across(arriveTo(row))
		};
		const ends = [start.at, start.from, start.to, end.at, end.from, end.to];
		if (!ends.every(Number.isFinite)) return undefined;
		return vertical
			? RibbonPath.vertical(start, end, curvature)
			: RibbonPath.horizontal(start, end, curvature);
	}
</script>

<g class="ribbon">
	<GradientDefs paints={[fill, stroke]} />
	{#each rows as row, index (index)}
		{@const d = pathOf(row, index)}
		{#if d}
			<path
				{d}
				fill={fill.at(row, index)}
				fill-opacity={channelOpacity?.(row) ?? numberOf(styles.fillOpacity, row, index)}
				stroke={stroke.at(row, index)}
				stroke-width={numberOf(styles.strokeWidth, row, index)}
				stroke-opacity={numberOf(styles.strokeOpacity, row, index)}
				stroke-dasharray={colorOf(styles.strokeDasharray, row, index)}
				{...events.forRow(row, index)}
			/>
		{/if}
	{/each}
</g>
