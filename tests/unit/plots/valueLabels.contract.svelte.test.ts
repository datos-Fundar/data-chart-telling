import { render } from 'vitest-browser-svelte';
import { describe, test, expect } from 'vitest';
import type { Component } from 'svelte';
import BarPlot from '$lib/plots/ranking/bar/Plot.svelte';
import LinePlot from '$lib/plots/evolution/line/Plot.svelte';
import AreaPlot from '$lib/plots/evolution/area/Plot.svelte';
import ScatterPlot from '$lib/plots/correlation/scatter/Plot.svelte';
import PyramidPlot from '$lib/plots/distribution/pyramid/Plot.svelte';
import HistogramPlot from '$lib/plots/distribution/histogram/Plot.svelte';
import DensityPlot from '$lib/plots/distribution/density/Plot.svelte';
import HeatmapPlot from '$lib/plots/correlation/heatmap/Plot.svelte';
import ViolinPlot from '$lib/plots/distribution/violin/Plot.svelte';
import BoxPlot from '$lib/plots/distribution/box/Plot.svelte';
import LollipopPlot from '$lib/plots/ranking/lollipop/Plot.svelte';
import DumbbellPlot from '$lib/plots/ranking/dumbbell/Plot.svelte';
import ClevelandPlot from '$lib/plots/ranking/cleveland/Plot.svelte';
import BulletPlot from '$lib/plots/ranking/bullet/Plot.svelte';
import SlopePlot from '$lib/plots/evolution/slope/Plot.svelte';
import SparklinePlot from '$lib/plots/evolution/sparkline/Plot.svelte';
import ForestPlot from '$lib/plots/ranking/forest/Plot.svelte';
import TreemapPlot from '$lib/plots/part-of-a-whole/treemap/Plot.svelte';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';
import { ACTIVITY_BRANCHES, PENGUIN_COUNTS_BY_SEX } from '$datasets';
import { waitForSvg } from './_helpers/svg';

/**
 * What every plot kind must do with `styles.values`, whatever it writes its labels from: `replace` and `maxWidth`
 * reach the whole of each label. Each case swaps every line of a label for a mark, so a label the plot writes
 * without them stays as it is, and one where only part is swapped shows the mark beside what was left. A name and
 * its value are swapped each, as parts of the label. A plot kind with no case here fails the last test: add it, or
 * say why it writes none.
 */

const NUMERIC = Array.from({ length: 12 }, (_, i) => ({ x: i + 1, y: (i * 7) % 11, g: 'A' }));
const CATEGORIES = ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ x, y: i + 2, g: 'A' }));
/** Two series over the same categories: what a dumbbell joins. */
const DUAL = CATEGORIES.flatMap((d) => [
	{ ...d, g: 'before' },
	{ ...d, y: d.y + 3, g: 'after' }
]);
const PYRAMID = ['0-4', '5-9', '10-14', '15-19'].flatMap((age, i) => [
	{ age, pct: i + 1, sex: 'F' },
	{ age, pct: i + 2, sex: 'M' }
]);

type Kind = {
	/** Where the kind lives under `src/lib/plots`. */
	dir: string;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	Plot: Component<any>;
	props: Record<string, unknown>;
};

const KINDS: Kind[] = [
	{
		dir: 'ranking/bar',
		Plot: BarPlot,
		props: { data: CATEGORIES, x: 'x', y: 'y', scales: { x: { type: 'categorical' } } }
	},
	{ dir: 'evolution/line', Plot: LinePlot, props: { data: NUMERIC, x: 'x', y: 'y' } },
	{ dir: 'evolution/area', Plot: AreaPlot, props: { data: NUMERIC, x: 'x', y: 'y' } },
	{ dir: 'correlation/scatter', Plot: ScatterPlot, props: { data: NUMERIC, x: 'x', y: 'y' } },
	{
		dir: 'distribution/pyramid',
		Plot: PyramidPlot,
		props: { data: PYRAMID, x: 'pct', y: 'age', color: 'sex' }
	},
	{ dir: 'distribution/histogram', Plot: HistogramPlot, props: { data: NUMERIC, x: 'x' } },
	{ dir: 'distribution/density', Plot: DensityPlot, props: { data: NUMERIC, x: 'x' } },
	{
		dir: 'distribution/violin',
		Plot: ViolinPlot,
		props: {
			data: CATEGORIES.flatMap((d) => [0, 1, 2, 3].map((k) => ({ ...d, y: d.y + k }))),
			x: 'x',
			y: 'y'
		}
	},
	{
		dir: 'correlation/heatmap',
		Plot: HeatmapPlot,
		props: { data: NUMERIC.map((d) => ({ ...d, v: d.y })), x: 'x', y: 'g', color: 'v' }
	},
	{ dir: 'distribution/box', Plot: BoxPlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{ dir: 'ranking/lollipop', Plot: LollipopPlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{
		dir: 'ranking/dumbbell',
		Plot: DumbbellPlot,
		props: { data: DUAL, x: 'x', y: 'y', color: 'g' }
	},
	{ dir: 'ranking/cleveland', Plot: ClevelandPlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{ dir: 'ranking/bullet', Plot: BulletPlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{ dir: 'evolution/slope', Plot: SlopePlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{ dir: 'evolution/sparkline', Plot: SparklinePlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{ dir: 'ranking/forest', Plot: ForestPlot, props: { data: CATEGORIES, x: 'x', y: 'y' } },
	{
		dir: 'part-of-a-whole/treemap',
		Plot: TreemapPlot,
		props: { data: ACTIVITY_BRANCHES, value: 'value', grouping: 'sector.branch' }
	},
	{
		dir: 'flow/sankey',
		Plot: SankeyPlot,
		props: {
			data: PENGUIN_COUNTS_BY_SEX,
			columns: ['species', 'island', 'sex'],
			value: 'count'
		}
	}
];

/** The kinds that write no value label of their own, and why. */
const WRITES_NONE: Record<string, string> = {
	generic: 'draws the markers its author gives it',
	'map/geo': 'a map is not drawn on axes; its labels are its own markers'
};

const MARK = '§';
/** A line that is nothing but swapped text: one mark, or a name's and a value's side by side. */
const SWAPPED = new RegExp('^' + MARK + '( ' + MARK + ')*$');

/** Every line of a text a plot draws, one by one: a `tspan` when a text has them, else the text itself. */
const linesOf = (svg: SVGElement) =>
	Array.from(svg.querySelectorAll('text, tspan'))
		.filter((node) => node.childElementCount === 0)
		.map((node) => node.textContent ?? '');

async function draw(kind: Kind, values: Record<string, unknown>): Promise<string[]> {
	const { container } = render(kind.Plot, {
		width: 600,
		height: 400,
		...kind.props,
		styles: { values: { show: true, ...values } }
	});
	return linesOf(await waitForSvg(container));
}

describe.each(KINDS)('$dir value labels', (kind) => {
	test('replace reaches every line of every label, and nothing is left beside the swap', async () => {
		const lines = await draw(kind, { replace: [[/^.+$/, MARK]] });
		expect(lines.filter((line) => SWAPPED.test(line)).length, 'labels swapped').toBeGreaterThan(0);
		expect(lines.filter((line) => line.includes(MARK) && !SWAPPED.test(line))).toEqual([]);
	});

	test('maxWidth cuts what a label says, each line on its own', async () => {
		// Too narrow for anything but the ellipsis, so a label is written as nothing at all.
		const [whole, cut] = [await draw(kind, {}), await draw(kind, { maxWidth: 4 })];
		const unwritten = (lines: string[]) =>
			lines.filter((line) => line === '' || line.endsWith('…'));
		expect(unwritten(cut).length, 'labels cut').toBeGreaterThan(unwritten(whole).length);
	});
});

describe('every plot kind', () => {
	test('is in the value labels contract, or says why it writes none', () => {
		const found = Object.keys(
			import.meta.glob('../../../src/lib/plots/**/Plot.svelte', { query: '?url' })
		).map((path) => path.replace('../../../src/lib/plots/', '').replace('/Plot.svelte', ''));
		const known = [...KINDS.map((kind) => kind.dir), ...Object.keys(WRITES_NONE)];
		expect(found.filter((dir) => !known.includes(dir))).toEqual([]);
		expect(known.filter((dir) => !found.includes(dir))).toEqual([]);
	});
});
