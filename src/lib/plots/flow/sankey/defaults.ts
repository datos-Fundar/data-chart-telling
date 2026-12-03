import { FLOW_ROW } from '$lib/plots/families/graph/arrangements/FlowArrangement';
import { FlowGraph, GRAPH_NODE } from '$lib/plots/families/graph/FlowGraph';
import {
	buildMarks,
	context,
	isNode,
	isVertical,
	nodeWidthOf,
	stylesOf,
	titleRoomOf
} from '$lib/plots/flow/sankey/markers';
import { buildGraphDefaults } from '$lib/plots/families/graph/defaults';
import { SERIES_ID_KEY, SERIES_KEY } from '$lib/phases/transforms/TransformsPhase';
import { Margins } from '$lib/layout/margins/Margins';
import { NumberFormat } from '$lib/utils/NumberFormat';
import { getConfiguration } from '$lib/configuration/config.svelte';
import type { AxisPlotDefaults, ProcessedRow, Transform } from '$lib/types/phases';
import type { AxisFit } from '$lib/types/phases/scales/phase';
import type { FlowArrangement } from '$lib/types/arrangements/flow';
import type { SankeyRowContext } from '$lib/types/plots/flow/sankey/props';
import type { SankeyPlotState, SankeyPlotEnv } from '$lib/types/plots/flow/sankey/state';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = SankeyPlotState<any>;

/** A part of a whole, from `0` to `100`; `0` of nothing. */
const shareOf = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** The value of each of a table's columns along the strand a link belongs to. */
const strandOf = (state: State, row: ProcessedRow) =>
	Object.fromEntries((state.columns ?? []).map((column) => [column, row[column]]));

/** The rows a drawn link stands for: its own, or the links merged into it. */
const partsOf = (row: ProcessedRow) =>
	(row[FLOW_ROW.merged] as ProcessedRow[] | undefined) ?? [row];

/** A link's strand: the columns its merged links agree on keep their value. */
const commonStrandOf = (state: State, row: ProcessedRow) => {
	const strands = partsOf(row).map((part) => strandOf(state, part));
	return Object.fromEntries(
		Object.keys(strands[0])
			.filter((column) => strands.every((strand) => strand[column] === strands[0][column]))
			.map((column) => [column, strands[0][column]])
	);
};

/**
 * What a sankey knows of a node or a link, as the arrangement left it on its row: a node's share of its column,
 * and its links' own contexts; a link's share of what leaves its source and of what reaches its target.
 */
function contextOf(state: State): (row: ProcessedRow) => Omit<SankeyRowContext, 'series' | 'row'> {
	const graph = state.graph!;
	const nodes = (state.processedData?.data ?? []).filter(isNode);
	const valueOf = new Map(nodes.map((node) => [node[FLOW_ROW.node], Number(node[FLOW_ROW.value])]));
	const columnTotals = new Map<unknown, number>();
	for (const node of nodes) {
		const column = node[FLOW_ROW.x];
		columnTotals.set(column, (columnTotals.get(column) ?? 0) + Number(node[FLOW_ROW.value]));
	}
	const linkOf = (row: ProcessedRow): Omit<SankeyRowContext, 'series' | 'row'> => {
		const value = Number(row[FLOW_ROW.value]);
		const source = graph.labelOf(row[FLOW_ROW.source]);
		const target = graph.labelOf(row[FLOW_ROW.target]);
		return {
			kind: 'link',
			name: `${source} - ${target}`,
			source,
			target,
			column: String(row[FLOW_ROW.x1]),
			value,
			sourceShare: shareOf(value, valueOf.get(row[FLOW_ROW.source]) ?? 0),
			targetShare: shareOf(value, valueOf.get(row[FLOW_ROW.target]) ?? 0),
			start: {
				column: String(row[FLOW_ROW.x1]),
				y: (Number(row[FLOW_ROW.y1]) + Number(row[FLOW_ROW.y2])) / 2
			},
			end: {
				column: String(row[FLOW_ROW.x2]),
				y: (Number(row[FLOW_ROW.y3]) + Number(row[FLOW_ROW.y4])) / 2
			},
			...(state.strands ? { strand: commonStrandOf(state, row) } : {}),
			incoming: [],
			outgoing: [],
			x: row[FLOW_ROW.x1],
			y: undefined
		};
	};
	const linksOf = (links: unknown) =>
		((links as ProcessedRow[] | undefined) ?? []).map(
			(link) => ({ ...linkOf(link), row: link }) as SankeyRowContext
		);
	return (row) => {
		if (!isNode(row)) return linkOf(row);
		const value = Number(row[FLOW_ROW.value]);
		const name = graph.labelOf(row[FLOW_ROW.node]);
		return {
			kind: 'node',
			name,
			source: name,
			target: name,
			column: String(row[FLOW_ROW.x]),
			value,
			share: shareOf(value, columnTotals.get(row[FLOW_ROW.x]) ?? 0),
			incoming: linksOf(row[FLOW_ROW.incoming]),
			outgoing: linksOf(row[FLOW_ROW.outgoing]),
			x: row[FLOW_ROW.x],
			y: undefined
		};
	};
}

/**
 * The plot's nodes and links: a `flow` arrangement of its links, with its nodes tagged with their series while
 * they are the series, its gap between nodes the px `styles.nodes.padding` as a share of the plot's height, and
 * the author's `styles.arrangement`. A node the legend omits takes every link it is an end of with it. The
 * author's own transforms run after it in order.
 */
function buildTransforms(state: State, env: SankeyPlotEnv): Transform[] {
	const graph = state.graph!;
	const look = env.cfg.sankey;
	const styles = stylesOf(state);
	const box = Margins.resolve({ ...env.cfg.margins, ...state.margins }).contentBox(
		state.width,
		state.height
	);
	const padding = styles.nodes?.padding ?? look.nodes.padding;
	const room = titleRoomOf(state, env);
	const vertical = isVertical(state);
	// The values run along the plot's height, or along its width when the columns run down it.
	const length = vertical ? box.width : box.height;
	const omitted =
		graph.end && state.removedSeries?.mode === 'omit'
			? new Set(state.removedSeries.series.map((series) => series.name))
			: undefined;
	const kept: Transform[] = omitted?.size
		? [
				{
					type: 'filter',
					filter: (link: Record<string, unknown>) =>
						!omitted.has(graph.labelOf(graph.source(link))) &&
						!omitted.has(graph.labelOf(graph.target(link)))
				}
			]
		: [];
	const nodes = graph.end
		? graph.nodes.map((node) => {
				const label = node[GRAPH_NODE.label];
				return { ...node, [SERIES_KEY]: label, [SERIES_ID_KEY]: label };
			})
		: graph.nodes;
	/** What a link is known by before it is placed: its ends, its value and its strand. */
	const early = (link: Record<string, unknown>) =>
		({
			kind: 'link',
			source: graph.labelOf(graph.source(link)),
			target: graph.labelOf(graph.target(link)),
			value: Number(graph.value(link)),
			...(state.strands ? { strand: strandOf(state, link as never) } : {})
		}) as never as SankeyRowContext;
	const columns = new Set<string>(state.columns ?? []);
	const fill = styles.links?.fill;
	const mergeKey = (link: Record<string, unknown>) =>
		JSON.stringify([
			Object.entries(link).filter(
				([key]) => !columns.has(key) && key !== 'source' && key !== 'target' && key !== state.value
			),
			typeof fill === 'function' ? fill(early(link)) : fill,
			!!styles.links?.front?.(early(link))
		]);
	const flow = {
		type: 'flow',
		source: graph.source,
		target: graph.target,
		value: graph.value,
		nodes,
		id: GRAPH_NODE.id as never,
		column: graph.column as never,
		...(length > room ? { spacing: padding / (length - room) } : {}),
		...(vertical ? { orientation: 'vertical' as const } : {}),
		...(state.strands && state.columns
			? {
					strand: (link: Record<string, unknown>) =>
						JSON.stringify(Object.values(strandOf(state, link as never)))
				}
			: {}),
		...(styles.links?.front
			? { first: (link: Record<string, unknown>) => !!styles.links!.front!(early(link)) }
			: {}),
		// With strands, the links of one pair of nodes that look alike and carry the same fields are drawn as one.
		...(state.strands ? { merge: mergeKey } : {}),
		...styles.arrangement
	} as FlowArrangement;
	return [...kept, flow, ...(state.transforms ?? [])];
}

/**
 * The columns as a band scale whose bands are the nodes' px width, the first at the start of the plot and the last
 * at its end, and the values along the other axis from the top down (from the left, when the columns run down y),
 * with room beside them for the columns' names: whatever the author's `scales` leave unset.
 */
function buildFit(state: State, env: SankeyPlotEnv): Partial<Record<'x' | 'y', AxisFit>> {
	const options = state.processedData?.options ?? {};
	const columns = (options.columns as string[] | undefined) ?? [];
	const height = Number(options.height);
	const box = Margins.resolve({ ...env.cfg.margins, ...state.margins }).contentBox(
		state.width,
		state.height
	);
	const vertical = isVertical(state);
	const across = vertical ? box.height : box.width;
	const width = Math.min(nodeWidthOf(state, env), across);
	const count = columns.length;
	const padding =
		count > 1 && across > width
			? { paddingInner: (across - width * count) / (across - width), paddingOuter: 0 }
			: { paddingInner: 0, paddingOuter: width > 0 ? (across / width - 1) / 2 : 0 };
	// The columns' names sit beside the values, in px the value scale keeps free: whatever the plot's final size is.
	const top = Number.isFinite(height) && height > 0 ? height : 1;
	const room = titleRoomOf(state, env);
	const author = state.scales;
	const own = <T extends object>(given: object | undefined, fit: T): T =>
		Object.fromEntries(
			Object.entries(fit).filter(([key]) => (given as Record<string, unknown>)?.[key] === undefined)
		) as T;
	const bands = (given: object | undefined) =>
		({ ...own(given, { type: 'band', domain: columns, ...padding }), fitted: true }) as AxisFit;
	const values = (given: object | undefined, inset: 'insetTop' | 'insetLeft') =>
		({
			...own(given, { domain: [0, top], ...(room > 0 ? { [inset]: room } : {}) }),
			fitted: true
		}) as AxisFit;
	return vertical
		? { x: values(author.x, 'insetLeft'), y: bands(author.y) }
		: { x: bands(author.x), y: values(author.y, 'insetTop') };
}

/**
 * The plot's rows as its graph's links, as its timeline and facet sliced them: its own links, or the ones its
 * table's `columns` make, kept apart by every field the plot reads off them - its `color`, `opacity` and
 * `grouping`, and its facet's. `color` comes back as what it reads off a link, and `grouping` is spent on the
 * links, so neither splits the rows any further.
 */
function prepare(state: State): State {
	const facet = state.facet as { by?: unknown; rows?: unknown; cols?: unknown } | undefined;
	const graph = FlowGraph.of(
		(state.data ?? []) as Record<string, unknown>[],
		{
			from: state.from,
			to: state.to,
			value: state.value,
			nodes: state.nodes,
			columns: state.columns,
			strands: state.strands,
			reads: [state.color, state.opacity, state.grouping, facet?.by, facet?.rows, facet?.cols]
		},
		state.color as never
	);
	return { ...state, data: graph.links, color: graph.color, grouping: undefined, graph } as State;
}

/**
 * SankeyPlot, a graph kind: its rows are its links, laid out with their nodes by a `flow` arrangement in named
 * columns on x and in their own units on y. Its series are what `color` names: the nodes' labels, or a value of
 * the links'. The nodes are `bar` markers, the links one `ribbon` marker, and each node is labelled beside it.
 */
export function buildSankeyDefaults<TLink extends Record<string, unknown>>(): AxisPlotDefaults<
	SankeyPlotState<TLink>,
	SankeyPlotEnv
> {
	return buildGraphDefaults<SankeyPlotState<TLink>, SankeyPlotEnv>({
		seed: ({ from, to, nodes, columns, strands }) =>
			({ from, to, nodes, columns, strands }) as never,
		data: {
			prepare: prepare as never,
			discreteAxes: 0,
			segments: {
				// A link's `fill` can name an end or a gradient of the nodes' colors instead of a color of its own.
				color: (style) =>
					style?.nodes?.fill ??
					[style?.links?.fill].find(
						(fill) => fill !== 'source' && fill !== 'target' && fill !== 'gradient'
					),
				connect: false
			},
			// While the nodes are the series, every label is one, in the nodes' order. A label no link is drawn in
			// holds its node rows instead, so the legend lists it; the arrangement takes them for no link.
			orderSeries: (series, state) => {
				const graph = state.graph;
				if (!graph?.end) return series;
				const byName = new Map(series.map((s) => [s.name, s]));
				return graph.labels.map(
					(label) =>
						byName.get(label) ?? {
							name: label,
							data: graph.nodes.filter((node) => node[GRAPH_NODE.label] === label)
						}
				);
			}
		},
		transforms: { transforms: buildTransforms },
		context: (state) => contextOf(state) as (row: never) => object,
		scales: {
			defaults: () => ({ y: { reverse: true } }),
			fit: buildFit
		},
		// Each node is labelled beside it, toward the plot's middle, with its value as the display fields write it.
		styles: {
			values: {
				show: true,
				layout: 'path',
				layouts: {
					path: { edge: 'inner', side: 'outside' },
					box: { anchor: 'middle' },
					point: { anchor: 'middle', side: 'on' }
				},
				formatFor: (state) => {
					const number = NumberFormat.of(NumberFormat.displayOf(state.values), getConfiguration());
					return (value) => number(value);
				}
			}
		},
		markers: { marks: buildMarks },
		hover: {
			// A node is found at its top, a link where it leaves, halfway across: no two rows share a place.
			position: (state) => {
				const column = (row: ProcessedRow) => (isNode(row) ? row[FLOW_ROW.x] : row[FLOW_ROW.x1]);
				const value = (row: ProcessedRow) =>
					isNode(row)
						? Number(row[FLOW_ROW.y1])
						: (Number(row[FLOW_ROW.y1]) + Number(row[FLOW_ROW.y2])) / 2;
				return isVertical(state)
					? { x: value as never, y: column as never }
					: { x: column as never, y: value as never };
			},
			// A hovered node lights up its links, and a hovered link its whole strand.
			related: (state) => {
				const links = state.strands
					? (state.processedData?.data ?? []).filter((row) => !isNode(row))
					: [];
				const keys = (row: ProcessedRow) =>
					partsOf(row).map((part) => JSON.stringify(Object.values(strandOf(state, part))));
				return ((row: ProcessedRow) =>
					isNode(row)
						? [
								...((row[FLOW_ROW.incoming] as ProcessedRow[] | undefined) ?? []),
								...((row[FLOW_ROW.outgoing] as ProcessedRow[] | undefined) ?? [])
							]
						: (() => {
								const mine = new Set(keys(row));
								return links.filter((link) => keys(link).some((key) => mine.has(key)));
							})()) as never;
			},
			// The hovered shapes stand out, the others stay as they are.
			marker: (_state, env) => ({
				back: [],
				front: [],
				active: { fillOpacity: env.cfg.sankey.links.activeFillOpacity }
			}),
			shape: (state, row) => {
				const vertical = isVertical(state);
				if (isNode(row))
					return vertical
						? {
								type: 'bar',
								role: 'segment',
								isHorizontal: true,
								y: FLOW_ROW.x,
								x1: FLOW_ROW.y1,
								x2: FLOW_ROW.y2
							}
						: { type: 'bar', role: 'segment', x: FLOW_ROW.x, y1: FLOW_ROW.y1, y2: FLOW_ROW.y2 };
				return vertical
					? {
							type: 'ribbon',
							orientation: 'vertical',
							y1: FLOW_ROW.x1,
							y2: FLOW_ROW.x2,
							x1: FLOW_ROW.y1,
							x2: FLOW_ROW.y2,
							x3: FLOW_ROW.y3,
							x4: FLOW_ROW.y4
						}
					: {
							type: 'ribbon',
							x1: FLOW_ROW.x1,
							x2: FLOW_ROW.x2,
							y1: FLOW_ROW.y1,
							y2: FLOW_ROW.y2,
							y3: FLOW_ROW.y3,
							y4: FLOW_ROW.y4
						};
			},
			format: (state) => {
				const number = NumberFormat.of(NumberFormat.displayOf(state.values), getConfiguration());
				return ((row: ProcessedRow) => {
					const own = context(row);
					return `${own.name}: ${number(own.value!)}`;
				}) as (row: never) => string;
			},
			label: () => ((row: ProcessedRow) => context(row).name) as (row: never) => string
		}
	});
}
