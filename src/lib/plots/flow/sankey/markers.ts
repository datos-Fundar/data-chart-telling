import { FLOW_ROW } from '$lib/plots/families/graph/arrangements/FlowArrangement';
import { SERIES_KEY } from '$lib/phases/transforms/TransformsPhase';
import { RowContext } from '$lib/phases/context/RowContext';
import type { ProcessedRow } from '$lib/types/phases';
import type {
	AxisBasedMarkersConfig,
	BarMarkerConfig,
	RibbonMarkerConfig,
	TextMarkerConfig
} from '$lib/types/markers/common';
import type { SankeyStylesConfig } from '$lib/types/layout/styles/sankey';
import type { SankeySegmentStyle } from '$lib/types/plots/segments/common';
import type { SankeyRowContext } from '$lib/types/plots/flow/sankey/props';
import type { SankeyPlotState, SankeyPlotEnv } from '$lib/types/plots/flow/sankey/state';
import type { FlowEnd } from '$lib/types/plots/families/graph';
import type { Paint } from '$lib/types/plots/styling';
import { Gradient } from '$lib/markers/utils/Gradient';
import { isInOrderedRange, resolveSegmentsForShape } from '$lib/plots/utils/segments';
import { Grouping } from '$lib/utils/grouping';
import { resolveAccessor } from '$lib/utils/accessors';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = SankeyPlotState<any>;

/** The plot's `styles`, as a sankey reads them. */
export const stylesOf = (state: State) => (state.styles ?? {}) as SankeyStylesConfig;

/** Whether a row the arrangement produced is a node, not a link. */
export const isNode = (row: ProcessedRow) => row[FLOW_ROW.kind] === 'node';

/** What the plot knows of a node or a link, as the "context" phase left it on its row. */
export const context = (row: ProcessedRow) => RowContext.of<SankeyRowContext>(row);

/** A node's width in px. */
export const nodeWidthOf = (state: State, env: SankeyPlotEnv) =>
	stylesOf(state).nodes?.width ?? env.cfg.sankey.nodes.width;

/** Whether the columns run down y instead of along x. */
export const isVertical = (state: State) => stylesOf(state).orientation === 'vertical';

/** The line height of a column's name, as a multiple of its font size. */
const TITLE_LINE_HEIGHT = 1.2;

/** The width of a character of a column's name, as a multiple of its font size, for the room it takes at the left. */
const TITLE_CHAR_WIDTH = 0.7;

/** The names of the columns, as the nodes name them. */
function columnNamesOf(state: State): string[] {
	const column = state.graph?.column;
	if (column === undefined) return [];
	const read = resolveAccessor(column as never) as (row: unknown) => unknown;
	return [...new Set((state.graph?.nodes ?? []).map((node) => String(read(node))))];
}

/**
 * The room the columns' names take, in px: above the values while the columns run along x, and to the left of them,
 * as wide as the longest name, in bold, is guessed to be, while they run down y; none while the columns have no names.
 */
export const titleRoomOf = (state: State, env: SankeyPlotEnv) => {
	if (state.graph?.column === undefined) return 0;
	const { fontSize, labelGap } = env.cfg.sankey;
	if (!isVertical(state)) return fontSize * TITLE_LINE_HEIGHT + labelGap;
	const longest = Math.max(0, ...columnNamesOf(state).map((name) => name.length));
	return longest * fontSize * TITLE_CHAR_WIDTH + labelGap;
};

/**
 * What the plot's `segments` set on its nodes and links, the shapes it segments: a node reads the key of its
 * label; a link, its series' and its path's (`'source.target'`). An area is read on the axis the columns are laid
 * on, x, as a range of columns: it covers a node in them, and a link with both ends in them.
 */
function segmentStylesOf(state: State) {
	const columns = ((state.processedData?.options.columns ?? []) as unknown[]).map(String);
	const styleOf = <TPart extends keyof SankeySegmentStyle>(
		part: TPart,
		keys: string[],
		ends: unknown[]
	): NonNullable<SankeySegmentStyle[TPart]> =>
		Object.assign(
			{},
			...resolveSegmentsForShape(state.segments ?? {}, keys, (area) =>
				ends.every((end) => isInOrderedRange(columns, area.x, String(end)))
			).map((segment) => segment.styles?.[part])
		);
	return {
		node: (row: ProcessedRow) => styleOf('nodes', [context(row).name], [row[FLOW_ROW.x]]),
		link: (row: ProcessedRow, series: string) => {
			const { source, target } = context(row);
			const path = `${source}${Grouping.SEPARATOR}${target}`;
			return styleOf('links', [series, path], [row[FLOW_ROW.x1], row[FLOW_ROW.x2]]);
		}
	};
}

/**
 * The plot's own marks: links under nodes, each node with its label, and the columns' names. While the nodes are
 * the series each node takes its series' color, and each link the color of the node at `styles.links.fill`'s end,
 * or a gradient from its source's to its target's; while the links are, each link takes its own and the nodes a
 * neutral fill. `segments` restyle them over `styles`, and a series the legend dims dims its nodes and links over
 * both.
 */
export function buildMarks(state: State, env: SankeyPlotEnv): AxisBasedMarkersConfig[] {
	const rows = state.processedData?.data ?? [];
	if (!rows.length) return [];
	const graph = state.graph!;
	const look = env.cfg.sankey;
	const styles = stylesOf(state);
	const vertical = isVertical(state);
	const nodes = rows.filter(isNode);
	const links = rows.filter((row) => !isNode(row));
	const colorOf = (series: unknown) => state.colorForSeries!(String(series));
	const dimmed = (series: unknown) => env.interaction?.fillFor(String(series));

	/** What a link's `fill` and `front` read: for links merged into one, the strand of one of them, which look alike. */
	const paintContext = (row: ProcessedRow) => {
		const context_ = context(row);
		const first = (row[FLOW_ROW.merged] as ProcessedRow[] | undefined)?.[0];
		return first && context_.strand
			? {
					...context_,
					strand: Object.fromEntries((state.columns ?? []).map((key) => [key, first[key]]))
				}
			: context_;
	};
	const { fill: linkFill = 'source', curvature, front, ...linkStyle } = styles.links ?? {};
	const segments = segmentStylesOf(state);
	/** What a link's fill names: an end whose node colors it, or a color of its own. */
	const resolve = (fill: typeof linkFill, row: ProcessedRow) =>
		typeof fill === 'function' ? fill(paintContext(row)) : fill;
	/** The end whose node colors a fill: its source's for a gradient, which starts in it. */
	const endOf = (fill: unknown): FlowEnd | undefined => {
		if (fill === 'gradient' || Gradient.is(fill)) return 'source';
		return fill === 'source' || fill === 'target' ? (fill as FlowEnd) : undefined;
	};
	/** The series of a link's node at `end` while the nodes are the series, else the link's own. */
	const seriesAt = (row: ProcessedRow, end: FlowEnd | undefined) =>
		graph.end && end ? graph.labelOf(row[FLOW_ROW[end]]) : row[SERIES_KEY];
	/**
	 * The series a link is drawn in: the label of its node at the end `styles.links.fill` names while the nodes are
	 * the series, else its own. A segment's fill repaints a link without moving it to another series.
	 */
	const linkSeries = (row: ProcessedRow) => seriesAt(row, endOf(resolve(linkFill, row)));
	/** What the segments say of each link, read once. */
	const linkStyles = new Map(
		links.map((row) => [row, segments.link(row, String(linkSeries(row)))])
	);
	/**
	 * What a link is painted with: its node's color at its end, a gradient between its two nodes' colors (its own
	 * color while the links are the series), a gradient of the author's with its series' color where a stop has
	 * none, or a color of its own.
	 */
	const paintOf = (row: ProcessedRow): Paint | undefined => {
		const fill = resolve(linkStyles.get(row)?.fill ?? linkFill, row);
		const end = endOf(fill);
		const series = seriesAt(row, end);
		if (fill === 'gradient')
			return graph.end
				? { gradient: [colorOf(seriesAt(row, 'source')), colorOf(seriesAt(row, 'target'))] }
				: colorOf(series);
		if (Gradient.is(fill)) return Gradient.tint(fill, colorOf(series));
		return end ? colorOf(series) : (fill as string | undefined);
	};
	/** The rest of what the segments set on a link, each field falling back to `styles.links`, then the ribbon's own. */
	const overrides = Object.fromEntries(
		[...new Set([...linkStyles.values()].flatMap((style) => Object.keys(style ?? {})))]
			.filter((key) => key !== 'fill' && key !== 'fillOpacity')
			.map((key) => {
				const field = key as keyof typeof linkStyle;
				const fallback = linkStyle[field] ?? (env.cfg.ribbon as Record<string, unknown>)[key];
				return [key, (row: ProcessedRow) => linkStyles.get(row)?.[field] ?? fallback];
			})
	);
	const ribbon: RibbonMarkerConfig = {
		type: 'ribbon',
		data: front
			? [
					...links.filter((row) => !front(paintContext(row))),
					...links.filter((row) => front(paintContext(row)))
				]
			: links,
		...(vertical
			? {
					orientation: 'vertical' as const,
					y1: FLOW_ROW.x1 as never,
					y2: FLOW_ROW.x2 as never,
					x1: FLOW_ROW.y1 as never,
					x2: FLOW_ROW.y2 as never,
					x3: FLOW_ROW.y3 as never,
					x4: FLOW_ROW.y4 as never
				}
			: {
					x1: FLOW_ROW.x1 as never,
					x2: FLOW_ROW.x2 as never,
					y1: FLOW_ROW.y1 as never,
					y2: FLOW_ROW.y2 as never,
					y3: FLOW_ROW.y3 as never,
					y4: FLOW_ROW.y4 as never
				}),
		curvature: curvature ?? look.links.curvature,
		...(state.opacity !== undefined ? { opacity: state.opacity as never } : {}),
		styles: {
			...linkStyle,
			...overrides,
			fill: (row: ProcessedRow) => dimmed(linkSeries(row))?.fill ?? paintOf(row)!,
			fillOpacity: (row: ProcessedRow) =>
				dimmed(linkSeries(row))?.fillOpacity ??
				linkStyles.get(row)?.fillOpacity ??
				linkStyle.fillOpacity ??
				look.links.fillOpacity
		},
		legend: false,
		hover: 'style'
	};

	/** The nodes split by series while they are the series, and by what the segments set on them: a bar each. */
	const groups = new Map<
		string,
		{ series: unknown; own: ReturnType<typeof segments.node>; data: ProcessedRow[] }
	>();
	for (const row of nodes) {
		const series = graph.end ? row[SERIES_KEY] : undefined;
		const own = segments.node(row);
		const id = JSON.stringify([series ?? null, own]);
		const group = groups.get(id) ?? groups.set(id, { series, own, data: [] }).get(id)!;
		group.data.push(row);
	}
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { width, padding, ...nodeStyle } = styles.nodes ?? {};
	const label = labelOf(state, env);
	const bars = [...groups.values()].map(({ series, own, data }): BarMarkerConfig => {
		const dim = graph.end ? dimmed(series) : undefined;
		const style = { ...nodeStyle, ...own };
		const color = graph.end ? colorOf(series) : look.nodes.fill;
		return {
			type: 'bar',
			role: 'segment',
			data,
			...(vertical
				? {
						isHorizontal: true,
						y: FLOW_ROW.x as never,
						x1: FLOW_ROW.y1 as never,
						x2: FLOW_ROW.y2 as never
					}
				: {
						x: FLOW_ROW.x as never,
						y1: FLOW_ROW.y1 as never,
						y2: FLOW_ROW.y2 as never
					}),
			styles: {
				...style,
				fill: dim?.fill ?? (Gradient.over(style.fill, color) as string),
				fillOpacity: dim?.fillOpacity ?? style.fillOpacity ?? 1
			},
			...(label ? { label } : {})
		};
	});

	return [ribbon, ...bars, ...buildTitles(state, env)];
}

/**
 * A node's label, its bar's: its name and the value through it, side by side - over each other in its box.
 * While the nodes are the series, `color: 'series'` writes each in its node's color.
 */
function labelOf(state: State, env: SankeyPlotEnv): BarMarkerConfig['label'] {
	const labels = state.valueLabels?.show ? state.valueLabels : undefined;
	if (!labels) return undefined;
	const graph = state.graph;
	return labels.label(env, (row) => ({ name: context(row).name, value: labels.value(row) }), {
		fontSize: env.cfg.sankey.fontSize,
		...(graph?.end
			? { seriesColor: (row: ProcessedRow) => state.colorForSeries!(String(row[SERIES_KEY])) }
			: {})
	});
}

/**
 * The name of each column over it, when the nodes stand in named columns, in the room the y scale keeps for them
 * above its values: the first one starts at its left edge and the last one ends at its right, so neither leaves
 * the plot.
 */
function buildTitles(state: State, env: SankeyPlotEnv): TextMarkerConfig[] {
	const columns = (state.processedData?.options.columns as string[] | undefined) ?? [];
	if (state.graph?.column === undefined || !columns.length) return [];
	const look = env.cfg.sankey;
	if (isVertical(state))
		return [
			{
				type: 'text',
				data: columns.map((column) => ({ column })),
				x: () => 0,
				y: 'column',
				text: 'column',
				textAnchor: 'end',
				lineAnchor: 'middle',
				dx: -look.labelGap,
				styles: { fontSize: look.fontSize, fontWeight: 'bold' }
			} as TextMarkerConfig
		];
	const half = nodeWidthOf(state, env) / 2;
	const first = columns[0];
	const last = columns.at(-1);
	const sideOf = (column: string) =>
		columns.length === 1
			? 'middle'
			: column === first
				? 'start'
				: column === last
					? 'end'
					: 'middle';
	const shift = { start: -half, middle: 0, end: half } as const;
	return [
		{
			type: 'text',
			data: columns.map((column) => ({ column })),
			x: 'column',
			y: () => 0,
			text: 'column',
			lineAnchor: 'bottom',
			dy: -look.labelGap,
			dx: (row: { column: string }) => shift[sideOf(row.column)],
			textAnchor: (row: { column: string }) => sideOf(row.column),
			styles: { fontSize: look.fontSize, fontWeight: 'bold' }
		} as TextMarkerConfig
	];
}
