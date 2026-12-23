<script lang="ts" generics="TData extends Record<string, unknown>">
	import { getContext, untrack } from 'svelte';
	import type { Writable } from 'svelte/store';
	import { AxisX, AxisY, GridX, GridY } from 'svelteplot';
	import { usePlot } from '$lib/layout/plot/usePlot';
	import { getConfiguration } from '$lib/configuration/config.svelte';
	import { NiceTicks } from '$lib/layout/scales/NiceTicks';
	import { EdgeTicks } from '$lib/layout/scales/EdgeTicks';
	import { TickLines } from '$lib/layout/scales/TickLines';
	import MultilineYTicks from '$lib/layout/scales/MultilineYTicks.svelte';
	import { DISCRETE_SCALE_TYPES } from '$lib/types/layout/scales';
	import type { AxisBasedScalesConfig } from '$lib/types/layout/scales';
	import type { AxisValue } from '$lib/types/layout/mapping';
	import type { PlotLayoutState } from '$lib/types/layout/plot';

	/** Axis ticks, titles and grid lines for the plot kinds with an x/y axis pair. */
	let {
		data,
		getX,
		getY,
		width,
		height,
		numericMargins,
		scales,
		edgeDomains = undefined,
		tickValues = undefined,
		state: plotState
	}: {
		data: TData[];
		getX: (d: TData) => AxisValue;
		getY: (d: TData) => AxisValue;
		width: number;
		height: number;
		numericMargins: { top: number; right: number; bottom: number; left: number };
		scales?: AxisBasedScalesConfig<TData>;
		/**
		 * Where to leave the domain an axis widens to when an edge tick's
		 * `'extend'` resolved a collision (see `EdgeTicks`), for the plot to give its scale.
		 */
		edgeDomains?: Map<'x' | 'y', [number, number]>;
		/** The labels a category axis writes, when it leaves some out for want of room. */
		tickValues?: Partial<Record<'x' | 'y', string[]>>;
		/** The plot's state: its fitted axes and the y channel's field, which titles a vertical y axis with no rows. */
		state: Pick<PlotLayoutState, 'fittedAxes' | 'sharedAxes' | 'channels'>;
	} = $props();

	const fittedAxes = $derived(plotState.fittedAxes);
	const sharedAxes = $derived(plotState.sharedAxes);
	const yField = $derived.by(() => {
		const source = plotState.channels?.y?.source;
		return typeof source === 'string' ? source : undefined;
	});

	const cfg = $derived(getConfiguration());
	const plot = usePlot().svelteplot;

	const xValues = $derived(data.map(getX));
	const yValues = $derived(data.map(getY));

	/** `[min, max]` of a numeric pinned `scale.domain`, else of `values`. */
	function axisExtent(
		scale: AxisBasedScalesConfig<TData>['x'],
		values: AxisValue[]
	): [number, number] | undefined {
		const domainNumbers = scale?.domain?.filter((d): d is number => typeof d === 'number');
		const source =
			domainNumbers && domainNumbers.length >= 2
				? domainNumbers
				: values.filter((v): v is number => typeof v === 'number');
		if (source.length < 2) return undefined;
		const lo = Math.min(...source);
		const hi = Math.max(...source);
		return hi > lo ? [lo, hi] : undefined;
	}

	/** An axis paired with a discrete scale plays the "index" role for the pair, so *this* axis is the plain magnitude/value one (see `autoTickCount`, `edgeTicksOf`). */
	const isDiscreteType = (type: string) =>
		(DISCRETE_SCALE_TYPES as readonly string[]).includes(type);

	/**
	 * Tick count for an index-like axis: its distinct values, at most what fits
	 * the pixel span. Unset when the caller sets tick density or the domain.
	 */
	function autoTickCount(
		oppositeType: string | undefined,
		scale: AxisBasedScalesConfig<TData>['x'],
		values: AxisValue[],
		span: number,
		spacing: number,
		min: number
	): number | undefined {
		if (
			scale?.ticks != null ||
			scale?.tickSpacing != null ||
			scale?.interval != null ||
			scale?.domain != null
		)
			return undefined;
		if (oppositeType != null && isDiscreteType(oppositeType)) return undefined;
		const uniqueCount = new Set(values.map(String)).size;
		const natural = NiceTicks.count(span, spacing, min);
		return uniqueCount >= 2 && uniqueCount < natural ? uniqueCount : undefined;
	}

	/** Forces a whole-unit tick interval on an integer domain that spans fewer integers than the pixel span would naturally want ticks for. */
	function integerTickInterval(
		scale: AxisBasedScalesConfig<TData>['x'],
		values: AxisValue[],
		span: number,
		spacing: number,
		min: number
	): number | undefined {
		if (scale?.ticks != null || scale?.tickSpacing != null || scale?.interval != null)
			return undefined;
		if (scale?.type != null && scale.type !== 'linear' && scale.type !== 'auto') return undefined;
		const extent = axisExtent(scale, values);
		if (!extent) return undefined;
		const [lo, hi] = extent;
		if (!Number.isInteger(lo) || !Number.isInteger(hi)) return undefined;
		const numbers = values.filter((v): v is number => typeof v === 'number');
		if (numbers.length === 0 || !numbers.every(Number.isInteger)) return undefined;
		return hi - lo < NiceTicks.count(span, spacing, min) ? 1 : undefined;
	}

	const xSpan = $derived(Math.max(0, width - numericMargins.left - numericMargins.right));
	const ySpan = $derived(Math.max(0, height - numericMargins.top - numericMargins.bottom));

	const xTickCount = $derived(
		autoTickCount(plot.scales.y.type, scales?.x, xValues, xSpan, NiceTicks.SPACING.x, 3)
	);
	const yTickCount = $derived(
		autoTickCount(plot.scales.x.type, scales?.y, yValues, ySpan, NiceTicks.SPACING.y, 2)
	);

	const xTickInterval = $derived(
		integerTickInterval(scales?.x, xValues, xSpan, NiceTicks.SPACING.x, 3)
	);
	const yTickInterval = $derived(
		integerTickInterval(scales?.y, yValues, ySpan, NiceTicks.SPACING.y, 2)
	);

	/**
	 * A continuous axis' nice ticks plus the data's first and last values (see
	 * {@link EdgeTicks}), when its other axis is continuous too and the author
	 * left its density and domain to the plot. Unset otherwise.
	 */
	function edgeTicksOf(
		axis: 'x' | 'y',
		type: string | undefined,
		oppositeType: string | undefined,
		scale: AxisBasedScalesConfig<TData>['x'],
		values: AxisValue[],
		span: number,
		min: number
	) {
		const shared = sharedAxes?.includes(axis) ?? false;
		if (
			scale?.ticks != null ||
			scale?.tickSpacing != null ||
			scale?.interval != null ||
			(scale?.domain != null && !fittedAxes?.includes(axis) && !shared)
		)
			return undefined;
		if (type != null && isDiscreteType(type)) return undefined;
		if (oppositeType != null && isDiscreteType(oppositeType)) return undefined;
		if (scale?.type != null && scale.type !== 'linear' && scale.type !== 'auto') return undefined;
		// A shared domain is the same on every frame and panel, so the edges are its ends, not this slice's rows.
		const source = shared ? (scale?.domain ?? values) : values;
		const present = source.filter((v) => v != null);
		if (!present.every((v) => typeof v === 'number')) return undefined;
		return EdgeTicks.build({
			axis,
			values: (present as number[]).filter(Number.isFinite),
			span,
			spacing: NiceTicks.SPACING[axis],
			min,
			fontSize: cfg.axis.fontSize,
			options: EdgeTicks.resolve(scale?.edgeTicks, cfg.axis.edgeTicks[axis])
		});
	}

	const xEdgeTicks = $derived(
		edgeTicksOf('x', plot.scales.x.type, plot.scales.y.type, scales?.x, xValues, xSpan, 3)
	);
	const yEdgeTicks = $derived(
		edgeTicksOf('y', plot.scales.y.type, plot.scales.x.type, scales?.y, yValues, ySpan, 2)
	);

	// Hands the plot the domain an axis widens to, only when it changes.
	$effect(() => {
		const next = { x: xEdgeTicks?.domain, y: yEdgeTicks?.domain };
		untrack(() => {
			for (const axis of ['x', 'y'] as const) {
				const domain = next[axis];
				const current = edgeDomains?.get(axis);
				if (domain?.[0] === current?.[0] && domain?.[1] === current?.[1]) continue;
				if (domain) edgeDomains?.set(axis, domain);
				else edgeDomains?.delete(axis);
			}
		});
	});

	/** A turned label is written on one line: the axis does not wrap it. */
	const turned = $derived(scales?.x?.tickRotate ? { wordwrap: false } : {}) as Record<
		string,
		unknown
	>;

	/**
	 * The labels of a band y axis whose `tickFormat` writes some on several lines. svelteplot's axis joins the
	 * lines of a label with spaces, so such an axis hides its labels and `MultilineYTicks` draws them.
	 */
	const multilineY = $derived.by(() => {
		const format = scales?.y?.tickFormat;
		if (typeof format !== 'function' || plot.scales.y.type !== 'band') return undefined;
		const ticks: unknown[] = tickValues?.y ?? plot.scales.y.fn?.domain?.() ?? [];
		const lines = TickLines.ofTicks(ticks, format);
		return TickLines.isMultiline(lines) ? { ticks, lines } : undefined;
	});

	const yTitleFontSize = $derived(scales?.y?.titleFontSize ?? cfg.axis.titleFontSize);

	/**
	 * Vertical Y-axis title placement, when `scales.y.labelOrientation === 'vertical'`:
	 * `scales.y.label`, else the channel name svelteplot would title the axis with.
	 */
	const verticalYLabel = $derived.by(() => {
		if (scales?.y?.labelOrientation !== 'vertical' || scales.y.label === false) return null;
		const text =
			scales.y.label || plot.scales.y.autoTitle || (data.length === 0 ? yField : undefined);
		if (!text) return null;
		const position = scales.y.labelPosition ?? 'middle';
		const x = yTitleFontSize;
		const top = numericMargins.top;
		const bottom = height - numericMargins.bottom;
		const y = position === 'top' ? top : (top + bottom) / 2;
		return { text, x, y, anchor: position === 'top' ? ('end' as const) : ('middle' as const) };
	});

	// svelteplot sizes an `'auto'` left margin to the widest need its marks
	// register here; a vertical title asks for the y axis' own plus its line.
	const { autoMarginLeft } = getContext<{ autoMarginLeft: Writable<Map<string, number>> }>(
		'svelteplot/autoMargins'
	);
	const marginId = `dct-vertical-y-label-${Math.random().toString(36).slice(2)}`;
	const VERTICAL_LABEL_GAP = 6;
	const axisMarginLeft = $derived(
		Math.max(0, ...[...$autoMarginLeft].filter(([id]) => id !== marginId).map(([, v]) => v))
	);
	$effect(() => {
		const wanted =
			verticalYLabel && (scales?.y?.axisDisplay ?? 'visible') === 'visible'
				? axisMarginLeft + Math.ceil(yTitleFontSize * 1.25) + VERTICAL_LABEL_GAP
				: undefined;
		untrack(() => {
			if (wanted === undefined) $autoMarginLeft.delete(marginId);
			else if ($autoMarginLeft.get(marginId) !== wanted) $autoMarginLeft.set(marginId, wanted);
		});
	});
	$effect(() => () => {
		$autoMarginLeft.delete(marginId);
	});

	// svelteplot measures its y tick labels through references it loses when a tick takes the place of a removed one
	// (seen as the plot settles on fewer ticks): the widest label is then left out and cut off. So they are measured
	// here too, off the DOM. svelteplot takes the widest need, so this one only adds what its own reading misses.
	let yAxisEl: SVGGElement | undefined = $state();
	const yLabelsMarginId = 'dct-y-labels-' + Math.random().toString(36).slice(2);
	$effect(() => {
		const el = yAxisEl;
		if (!el) return;
		const size = scales?.y?.tickSize ?? cfg.axis.yTickSize;
		const padding = scales?.y?.tickPadding ?? cfg.axis.yTickPadding;
		let frame: number | undefined;
		let cancelled = false;
		let written: string | undefined;
		const measure = () => {
			frame = undefined;
			const labels = [...el.querySelectorAll('g.tick text')];
			if (!labels.length) return;
			const widest = Math.max(...labels.map((label) => label.getBoundingClientRect().width));
			const wanted = Math.ceil(widest) + Math.max(0, size + padding);
			// The same labels measure a hair apart depending on where they are drawn: for them the room only grows,
			// or it would go back and forth for ever (see `PlotMargins`).
			const text = labels.map((label) => label.textContent).join('\n');
			const held = text === written ? ($autoMarginLeft.get(yLabelsMarginId) ?? 0) : 0;
			written = text;
			const next = Math.max(held, wanted);
			if ($autoMarginLeft.get(yLabelsMarginId) !== next) $autoMarginLeft.set(yLabelsMarginId, next);
		};
		const schedule = () => {
			if (!cancelled) frame ??= requestAnimationFrame(measure);
		};
		// Ticks come, go and change their text; moving them, which the margin itself does, is not watched.
		const observer = new MutationObserver(schedule);
		observer.observe(el, { childList: true, characterData: true, subtree: true });
		// Text measures right only once its fonts load.
		(document.fonts?.ready ?? Promise.resolve()).then(schedule);
		return () => {
			cancelled = true;
			observer.disconnect();
			if (frame !== undefined) cancelAnimationFrame(frame);
		};
	});
	$effect(() => () => {
		$autoMarginLeft.delete(yLabelsMarginId);
	});

	// The top y tick's label is centered on the plot's top edge, so it reaches
	// half its height above it - more than svelteplot's own 5px `'auto'` top margin.
	const { autoMarginTop } = getContext<{ autoMarginTop: Writable<Map<string, number>> }>(
		'svelteplot/autoMargins'
	);
	const tickMarginId = `dct-y-tick-${Math.random().toString(36).slice(2)}`;
	$effect(() => {
		const wanted =
			(scales?.y?.axisDisplay ?? 'visible') === 'visible'
				? Math.ceil(cfg.axis.fontSize / 2) + 2
				: undefined;
		untrack(() => {
			if (wanted === undefined) $autoMarginTop.delete(tickMarginId);
			else if ($autoMarginTop.get(tickMarginId) !== wanted)
				$autoMarginTop.set(tickMarginId, wanted);
		});
	});
	$effect(() => () => {
		$autoMarginTop.delete(tickMarginId);
	});

	// An x label centred on the domain's end reaches past the plot's right side; an `'auto'` right margin takes that much room.
	let xAxisEl: SVGGElement | undefined = $state();
	const { autoMarginRight } = getContext<{ autoMarginRight: Writable<Map<string, number>> }>(
		'svelteplot/autoMargins'
	);
	const overhangId = `dct-x-tick-overhang-${Math.random().toString(36).slice(2)}`;
	$effect(() => {
		const el = xAxisEl;
		// Read so a new axis, a new box or a new margin measures again.
		void [scales?.x, xEdgeTicks, tickValues?.x, plot.options.marginLeft, plot.facetWidth];
		if (!el) return;
		let frame: number | undefined;
		let cancelled = false;
		const measure = () => {
			if (cancelled) return;
			const labels = el.querySelectorAll('g.tick text');
			const last = labels.item(labels.length - 1);
			const svg = el.ownerSVGElement;
			const { marginLeft } = plot.options;
			if (last && svg && Number.isFinite(marginLeft) && Number.isFinite(plot.facetWidth)) {
				const edge = svg.getBoundingClientRect().left + Number(marginLeft) + plot.facetWidth;
				const overhang = Math.max(0, Math.ceil(last.getBoundingClientRect().right - edge));
				untrack(() => {
					if (overhang === 0) $autoMarginRight.delete(overhangId);
					else if ($autoMarginRight.get(overhangId) !== overhang)
						$autoMarginRight.set(overhangId, overhang);
				});
			}
		};
		// Text measures right only once its fonts load.
		(document.fonts?.ready ?? Promise.resolve()).then(() => {
			if (!cancelled) frame = requestAnimationFrame(measure);
		});
		return () => {
			cancelled = true;
			if (frame !== undefined) cancelAnimationFrame(frame);
		};
	});
	$effect(() => () => {
		$autoMarginRight.delete(overhangId);
	});
</script>

<!-- svelteplot draws once before any mark registers, on a `[NaN, NaN]` domain: ticks handed to it then have no place to go. -->
{#snippet axisX()}
	{@const ready = Number.isFinite(plot.scales.x.fn?.(plot.scales.x.domain[0]))}
	<AxisX
		ticks={(ready ? (xEdgeTicks?.ticks ?? tickValues?.x) : undefined) as string[] | undefined}
		{...turned}
		tickCount={xTickCount}
		interval={xTickInterval}
		tickSize={scales?.x?.tickSize ?? cfg.axis.xTickSize}
		tickPadding={scales?.x?.tickPadding ?? cfg.axis.xTickPadding}
		tickFontSize={cfg.axis.fontSize}
		titleFontSize={scales?.x?.titleFontSize ?? cfg.axis.titleFontSize}
	/>
{/snippet}
{#if scales?.x?.axisDisplay === 'hidden'}
	<g style:visibility="hidden" bind:this={xAxisEl}>{@render axisX()}</g>
{:else if scales?.x?.axisDisplay !== 'none'}
	<g bind:this={xAxisEl}>{@render axisX()}</g>
{/if}
{#snippet axisY()}
	{@const ready = Number.isFinite(plot.scales.y.fn?.(plot.scales.y.domain[0]))}
	<AxisY
		ticks={(ready ? (yEdgeTicks?.ticks ?? tickValues?.y) : undefined) as string[] | undefined}
		tickFormat={multilineY ? () => '' : undefined}
		tickCount={yTickCount}
		interval={yTickInterval}
		tickSize={scales?.y?.tickSize ?? cfg.axis.yTickSize}
		tickPadding={scales?.y?.tickPadding ?? cfg.axis.yTickPadding}
		tickFontSize={cfg.axis.fontSize}
		titleFontSize={scales?.y?.titleFontSize ?? cfg.axis.titleFontSize}
	/>
{/snippet}
{#if scales?.y?.axisDisplay === 'hidden'}
	<g style:visibility="hidden">{@render axisY()}</g>
{:else if scales?.y?.axisDisplay !== 'none'}
	<g bind:this={yAxisEl}>{@render axisY()}</g>
	{#if multilineY}
		<MultilineYTicks
			ticks={multilineY.ticks}
			lines={multilineY.lines}
			tickSize={scales?.y?.tickSize ?? cfg.axis.yTickSize}
			tickPadding={scales?.y?.tickPadding ?? cfg.axis.yTickPadding}
			fontSize={cfg.axis.fontSize}
		/>
	{/if}
{/if}
{#if verticalYLabel && (scales?.y?.axisDisplay ?? 'visible') === 'visible'}
	<text
		x={verticalYLabel.x}
		y={verticalYLabel.y}
		transform="rotate(-90, {verticalYLabel.x}, {verticalYLabel.y})"
		text-anchor={verticalYLabel.anchor}
		font-size={yTitleFontSize}
		fill="currentColor"
		opacity="0.8">{verticalYLabel.text}</text
	>
{/if}
{#if scales?.x?.grid}
	<GridX
		stroke={typeof scales.x.grid === 'object' ? scales.x.grid.stroke : undefined}
		strokeWidth={typeof scales.x.grid === 'object' ? scales.x.grid.strokeWidth : undefined}
		strokeOpacity={typeof scales.x.grid === 'object' ? scales.x.grid.strokeOpacity : undefined}
		strokeDasharray={typeof scales.x.grid === 'object' ? scales.x.grid.strokeDasharray : undefined}
	/>
{/if}
{#if scales?.y?.grid}
	<GridY
		stroke={typeof scales.y.grid === 'object' ? scales.y.grid.stroke : undefined}
		strokeWidth={typeof scales.y.grid === 'object' ? scales.y.grid.strokeWidth : undefined}
		strokeOpacity={typeof scales.y.grid === 'object' ? scales.y.grid.strokeOpacity : undefined}
		strokeDasharray={typeof scales.y.grid === 'object' ? scales.y.grid.strokeDasharray : undefined}
	/>
{/if}
