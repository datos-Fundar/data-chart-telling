import { describe, test, expect } from 'vitest';
import { TransformsPhase } from '$lib/phases/transforms/TransformsPhase';
import { StylesPhase } from '$lib/phases/styles/StylesPhase';
import { ContextPhase } from '$lib/phases/context/ContextPhase';
import { buildHeatmapDefaults } from '$lib/plots/correlation/heatmap/defaults';
import { DEFAULT_CONFIG } from '$lib/configuration/config.svelte';
import type { HeatmapPlotState, HeatmapPlotEnv } from '$lib/types/plots/correlation/heatmap/state';
import type { PlotStylesConfig } from '$lib/types/configuration/styling';
import type { CellMarkerConfig } from '$lib/types/markers/common';
import { stageOf } from '../../../_helpers/stages';
import { MarkerLabels } from '$lib/markers/labels/MarkerLabels';

/** The kind's "markers" stage: its own marks, the state's markers, then its value labels. */
const buildMarkers = stageOf(buildHeatmapDefaults<Row>(), 'markers');

// ── Fixtures ─────────────────────────────────────────────────────────────────

type Row = { row: string; col: string; value: number };

const FLAT: Row[] = [
	{ row: 'X', col: 'A', value: 10 },
	{ row: 'Y', col: 'B', value: 20 }
];

const ENV: HeatmapPlotEnv = {
	cfg: { ...DEFAULT_CONFIG, continuous: { min: '#000000', max: '#ffffff' } } as PlotStylesConfig,
	range: undefined
};

function buildAll(
	overrides: Partial<HeatmapPlotState<Row>> = {},
	envOverrides: Partial<HeatmapPlotEnv> = {}
) {
	const state: HeatmapPlotState<Row> = {
		segments: {},
		scales: {},
		width: 400,
		height: 300,
		flat: FLAT,
		resolvedSeries: [{ name: 'cells', x: 'col', y: 'row', data: FLAT }],
		channels: {
			x: { accessor: (d) => d.col },
			y: { accessor: (d) => d.row },
			color: { accessor: (d: Row) => d.value }
		},
		resolveColor: (row) => (row.value >= 15 ? 'hot' : 'cold'),
		...overrides
	};
	const env = { ...ENV, ...envOverrides };
	const styles = new StylesPhase<typeof state, HeatmapPlotEnv>(buildHeatmapDefaults<Row>().styles)
		.run;
	// Each row's context, which its value label reads its value from.
	const context = new ContextPhase<typeof state, HeatmapPlotEnv>(
		buildHeatmapDefaults<Row>().context
	).run;
	return (
		buildMarkers(
			styles(context(new TransformsPhase<typeof state>().run(state, env), env), env),
			env
		).markers ?? []
	);
}

/** The cells the phase draws, without its value labels. */
function build(...args: Parameters<typeof buildAll>) {
	return buildAll(...args).filter((m) => m.type === 'cell') as CellMarkerConfig[];
}

describe('buildMarkers - style grouping', () => {
	test('one marker per distinct resolved style bucket', () => {
		const markers = build();
		expect(markers).toHaveLength(1);
		expect(markers[0].data).toHaveLength(2);
	});

	test('a segment style split puts cells in separate buckets', () => {
		const markers = build({
			segments: {
				default: [{ areas: [{ x: { from: 'A', to: 'A' } }], styles: { fill: 'red' } }]
			}
		});
		expect(markers).toHaveLength(2);
	});
});

describe('buildMarkers - segment catch-all vs area-specific priority', () => {
	test('an area-specific segment overrides the catch-all regardless of list order', () => {
		const markers = build({
			segments: {
				default: [
					{ styles: { fillOpacity: 0.5 } },
					{ areas: [{ x: { from: 'A', to: 'A' } }], styles: { fill: 'red' } }
				]
			}
		});
		const cellA = markers.find((m) => (m.data as Row[]).some((d) => d.col === 'A'))!;
		expect(cellA.styles?.fillOpacity).toBe(0.5);
		expect((cellA.styles?.fill as (d: Row) => string)({ row: 'X', col: 'A', value: 10 })).toBe(
			'red'
		);
	});
});

describe('buildMarkers - segments by shape', () => {
	const ROWS: Row[] = [
		{ row: 'X', col: 'Z', value: 10 },
		{ row: 'X', col: 'M', value: 20 },
		{ row: 'X', col: 'A', value: 30 }
	];
	const withRows = (segments: HeatmapPlotState<Row>['segments']) =>
		build({
			flat: ROWS,
			segments,
			resolvedSeries: [{ name: 'cells', x: 'col', y: 'row', data: ROWS }]
		});

	test('an area ranges over the categories in the order their bands run', () => {
		const markers = withRows({
			default: [{ areas: [{ x: { from: 'Z', to: 'M' } }], styles: { stroke: 'red' } }]
		});
		const outlined = markers
			.filter((m) => m.styles?.stroke === 'red')
			.flatMap((m) => m.data as Row[]);
		expect(outlined.map((d) => d.col).sort()).toEqual(['M', 'Z']);
	});

	test("the author's domain orders the categories", () => {
		const markers = build({
			flat: ROWS,
			scales: { x: { domain: ['A', 'M', 'Z'] } },
			segments: {
				default: [{ areas: [{ x: { from: 'A', to: 'M' } }], styles: { stroke: 'red' } }]
			},
			resolvedSeries: [{ name: 'cells', x: 'col', y: 'row', data: ROWS }]
		});
		const outlined = markers
			.filter((m) => m.styles?.stroke === 'red')
			.flatMap((m) => m.data as Row[]);
		expect(outlined.map((d) => d.col).sort()).toEqual(['A', 'M']);
	});
});

describe('buildMarkers - legend range dimming', () => {
	test('a cell outside the active range gets the disabled-style override', () => {
		const markers = build(
			{},
			{ range: { min: 0, max: 15, mode: 'filter', disabledStyle: { opacity: 0.2 } } }
		);
		const dimmed = markers.find((m) => (m.data as Row[]).some((d) => d.value === 20))!;
		expect(dimmed.styles?.fillOpacity).toBe(0.2);
	});

	test('a cell inside the active range is untouched', () => {
		const markers = build(
			{},
			{ range: { min: 0, max: 15, mode: 'filter', disabledStyle: { opacity: 0.2 } } }
		);
		const inRange = markers.find((m) => (m.data as Row[]).some((d) => d.value === 10))!;
		expect(inRange.styles?.fillOpacity).toBe(1);
	});
});

describe('buildMarkers - fill', () => {
	test('falls back to resolveColor(row) when the segment sets no literal fill', () => {
		const [marker] = build();
		const fill = marker.styles?.fill as (d: Row) => string;
		expect(fill({ row: 'X', col: 'A', value: 10 })).toBe('cold');
		expect(fill({ row: 'Y', col: 'B', value: 20 })).toBe('hot');
	});
});

describe('buildMarkers - value labels', () => {
	/** The label each cell marker carries. */
	const labels = (markers: ReturnType<typeof buildAll>) =>
		markers.flatMap((m) => (m.type === 'cell' ? MarkerLabels.list(m) : []));
	const textOf = (label: { text: unknown }, d: Row) => (label.text as (d: Row) => string)(d);

	test('every cell is labelled with its own value by default, by the cell that draws it', () => {
		const markers = buildAll();
		expect(markers.every((m) => m.type === 'cell')).toBe(true);
		expect(markers.flatMap((m) => (m.type === 'cell' ? (m.data ?? []) : []))).toHaveLength(
			FLAT.length
		);
		const written = markers.flatMap((m) =>
			m.type === 'cell'
				? MarkerLabels.list(m).flatMap((label) =>
						(m.data ?? []).map((d) => textOf(label, d as Row))
					)
				: []
		);
		expect(written.sort()).toEqual(['10', '20']);
	});

	test('`values.show: false` hides them', () => {
		expect(labels(buildAll({ values: { show: false } }))).toHaveLength(0);
	});

	test('`values.format` formats each value', () => {
		const markers = buildAll({ values: { format: (context) => `${context.value}%` } });
		const cell = markers.find((m) => m.type === 'cell') as CellMarkerConfig;
		// A label reads its value off the context of the row its cell draws.
		const [label] = MarkerLabels.list(cell);
		const first = (cell.data ?? []).find((d) => (d as Row).value === 10) as Row;
		expect(textOf(label, first)).toBe('10%');
	});
});
