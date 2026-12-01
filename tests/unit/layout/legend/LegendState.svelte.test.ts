import { describe, test, expect, afterEach } from 'vitest';
import { LegendState } from '$lib/layout/legend/LegendState.svelte';
import { LegendText } from '$lib/layout/legend/LegendText';
import type { ContinuousLegendSection } from '$lib/types/layout/legend';
import { resetConfiguration, setConfiguration } from '$lib/configuration/config.svelte';

describe('LegendState - what the reader turned off', () => {
	test('toggle turns a series off with its action, and back on', () => {
		const legend = new LegendState();
		legend.toggle('A', { mode: 'dim' });
		expect(legend.isOff('A')).toBe(true);
		expect(legend.actionOf('A')).toEqual({ mode: 'dim' });
		legend.toggle('A', { mode: 'dim' });
		expect(legend.isOff('A')).toBe(false);
	});

	test('omits only while some series is off with `omit`', () => {
		const legend = new LegendState();
		legend.turnOff('A', { mode: 'hide' });
		expect(legend.omits).toBe(false);
		legend.turnOff('B', { mode: 'omit' });
		expect(legend.omits).toBe(true);
	});
});

describe('LegendState - turned off from code', () => {
	const run = (legend: LegendState, extension: Parameters<LegendState['offTargets']>[0]) =>
		legend.setOff(legend.offTargets(extension));

	test('a list dims, a map sets an opacity or a whole action', () => {
		const legend = new LegendState();
		run(legend, { off: ['A'] });
		expect(legend.actionOf('A')).toEqual({ mode: 'dim' });
		run(legend, { off: { A: 0.1, B: { mode: 'omit' } } });
		expect(legend.actionOf('A')).toEqual({ mode: 'dim', style: { opacity: 0.1 } });
		expect(legend.actionOf('B')).toEqual({ mode: 'omit' });
	});

	test('follows the value: a series it no longer lists is back on', () => {
		const legend = new LegendState();
		run(legend, { off: { A: 0.1, B: 0.2 } });
		run(legend, { off: { B: 0.3 } });
		expect(legend.isOff('A')).toBe(false);
		expect(legend.actionOf('B')).toEqual({ mode: 'dim', style: { opacity: 0.3 } });
		run(legend, undefined);
		expect(legend.isOff('B')).toBe(false);
	});

	test('leaves alone a series the reader turned off', () => {
		const legend = new LegendState();
		legend.turnOff('A', { mode: 'hide' });
		run(legend, { off: ['A'] });
		expect(legend.actionOf('A')).toEqual({ mode: 'hide' });
		run(legend, { off: [] });
		expect(legend.actionOf('A')).toEqual({ mode: 'hide' });
	});

	test('highlight dims every other series, and an `off` of its own wins', () => {
		const legend = new LegendState();
		legend.register(
			'p',
			['A', 'B', 'C'].map((name) => ({ type: 'series' as const, name, color: name }))
		);
		run(legend, { highlight: 'A', off: { C: { mode: 'omit' } } });
		expect(legend.isOff('A')).toBe(false);
		expect(legend.actionOf('B')).toEqual({ mode: 'dim' });
		expect(legend.actionOf('C')).toEqual({ mode: 'omit' });
		run(legend, { highlight: ['A', 'B'] });
		expect(legend.isOff('B')).toBe(false);
		expect(legend.actionOf('C')).toEqual({ mode: 'dim' });
	});
});

describe('LegendState - a series that is off stays listed', () => {
	const series = (...names: string[]) =>
		names.map((name) => ({ type: 'series' as const, name, color: `color-${name}` }));

	test('an omitted series keeps its entry, in its place, while it is off', () => {
		const legend = new LegendState();
		legend.register('p', series('A', 'B', 'C'));
		legend.turnOff('B', { mode: 'omit' });
		legend.register('p', series('A', 'C'));
		expect(legend.entries.map((e) => (e as { name: string }).name)).toEqual(['A', 'B', 'C']);
	});

	test('it is dropped once it is back on and the plot no longer draws it', () => {
		const legend = new LegendState();
		legend.register('p', series('A', 'B'));
		legend.turnOff('B', { mode: 'omit' });
		legend.register('p', series('A'));
		legend.turnOn('B');
		legend.register('p', series('A'));
		expect(legend.entries.map((e) => (e as { name: string }).name)).toEqual(['A']);
	});

	test('a series that is not off is not kept, and a new one is added after', () => {
		const legend = new LegendState();
		legend.register('p', series('A', 'B'));
		legend.register('p', series('B', 'C'));
		expect(legend.entries.map((e) => (e as { name: string }).name)).toEqual(['B', 'C']);
	});

	test('unregistering the plot drops its kept entries too', () => {
		const legend = new LegendState();
		legend.register('p', series('A', 'B'));
		legend.turnOff('B', { mode: 'omit' });
		legend.register('p', series('A'));
		legend.unregister('p');
		expect(legend.entries).toEqual([]);
	});
});

describe('LegendState - what the plots draw', () => {
	const plot = (names: string[], type: string) => ({
		resolvedSeries: names.map((name) => ({ name })),
		colorForSeries: (name: string) => `color-${name}`,
		markers: [{ type: 'text' }, { type }]
	});

	test("entriesOf reads each series in its color, drawn as the plot's first legend mark", () => {
		expect(LegendState.entriesOf(plot(['A'], 'line'))).toEqual([
			{ type: 'series', name: 'A', color: 'color-A', mark: 'line' }
		]);
	});

	test("a series drawn by several plots is one entry; unregistering drops a plot's own", () => {
		const legend = new LegendState();
		legend.register('p1', LegendState.entriesOf(plot(['A', 'B'], 'dot')));
		legend.register('p2', LegendState.entriesOf(plot(['B', 'C'], 'dot')));
		expect(legend.entries.map((e) => e.type === 'series' && e.name)).toEqual(['A', 'B', 'C']);
		legend.unregister('p2');
		expect(legend.entries).toHaveLength(2);
	});

	test('sections reads dots as circles, lines as strokes and color scales as a ramp', () => {
		const legend = new LegendState();
		legend.register('dots', LegendState.entriesOf(plot(['A'], 'dot')));
		legend.register('lines', LegendState.entriesOf(plot(['B'], 'line')));
		legend.register('ramp', [{ type: 'scale', channel: 'color', min: 0, max: 10 }]);
		const [discrete, continuous] = legend.sections();
		expect(discrete).toEqual({
			type: 'discrete',
			title: 'Series',
			items: [
				{ name: 'A', color: 'color-A', mark: 'dot' },
				{ name: 'B', color: 'color-B', mark: 'line', lineStyle: 'solid' }
			]
		});
		expect(continuous).toMatchObject({ type: 'continuous', min: 0, max: 10 });
	});
});

describe('LegendState - additions', () => {
	const plot = {
		resolvedSeries: [{ name: 'A' }, { name: 'B' }],
		colorForSeries: (name: string) => `color-${name}`,
		markers: [{ type: 'area' }]
	};

	test('items join the series section; sections follow the automatic ones', () => {
		const legend = new LegendState();
		legend.register('p', LegendState.entriesOf(plot));
		const [discrete, extra] = legend.sections({
			items: [{ name: 'note', color: 'gold' }],
			sections: [{ type: 'discrete', title: 'Extra', items: [{ name: 'x' }] }]
		});
		expect(discrete).toMatchObject({ items: [{ name: 'A' }, { name: 'B' }, { name: 'note' }] });
		expect(extra).toMatchObject({ title: 'Extra' });
	});

	test('a lone series with an added item shows both', () => {
		const legend = new LegendState();
		legend.register('p', LegendState.entriesOf({ ...plot, resolvedSeries: [{ name: 'A' }] }));
		expect(legend.sections({ items: [{ name: 'note' }] })).toHaveLength(1);
		expect(legend.sections()).toHaveLength(0);
	});

	test('a segment that names itself is an entry in its own color, drawn as the plot draws', () => {
		const entries = LegendState.entriesOf({
			...plot,
			segments: {
				B: [{ legend: 'B > 165 cm', styles: { fill: 'gold' } }, { styles: { fill: 'red' } }]
			}
		});
		expect(entries.at(-1)).toEqual({
			type: 'mark',
			name: 'B > 165 cm',
			label: 'B > 165 cm',
			color: 'gold',
			mark: 'area'
		});
	});

	test("a segment's entry is drawn in the color its plot kind reads from the style", () => {
		const entries = LegendState.entriesOf({
			...plot,
			segmentColor: (style: { stroke?: { stroke?: string } }) => style?.stroke?.stroke,
			segments: { B: [{ legend: 'Projection', styles: { stroke: { stroke: 'tomato' } } }] }
		} as never);
		expect(entries.at(-1)).toMatchObject({ name: 'Projection', color: 'tomato' });
	});

	test("a marker that names itself: its own color, else its series'; dashed when it draws dashed", () => {
		const entries = LegendState.entriesOf({
			...plot,
			markers: [
				{ type: 'area' },
				{ type: 'rule', series: 'A', legend: { label: 'Mean', lineStyle: 'dotted' } },
				{ type: 'line', legend: 'Trend', styles: { stroke: 'black', strokeDasharray: '4 2' } }
			]
		});
		const [mean, trend] = entries.filter((e) => e.type === 'mark');
		expect(mean).toMatchObject({ color: 'color-A', mark: 'line', lineStyle: 'dotted' });
		expect(trend).toMatchObject({ color: 'black', mark: 'line', lineStyle: 'dashed' });
	});
});

describe('LegendState.colorize', () => {
	test('an item naming a series takes its color, unless it sets one; other items keep theirs', () => {
		const legend = new LegendState();
		legend.register('p', [
			{ type: 'series', name: 'female', color: 'orange' },
			{ type: 'series', name: 'male', color: 'teal' }
		]);
		const [section] = legend.colorize([
			{
				type: 'discrete',
				items: [{ name: 'female' }, { name: 'male', color: 'black' }, { name: 'other' }]
			}
		]);
		expect(section.type === 'discrete' && section.items).toEqual([
			{ name: 'female', color: 'orange' },
			{ name: 'male', color: 'black' },
			{ name: 'other' }
		]);
	});
});

describe('LegendState - dot sizes', () => {
	const rows = [{ pop: 100 }, { pop: 1600 }, { pop: 400 }];
	const sized = (styles: Record<string, unknown>[]) => ({
		channels: { r: { source: 'pop' } },
		markers: styles.map((s) => ({ type: 'dot', data: rows, r: 'pop', styles: s }))
	});

	test('a dot sized by a field is a size entry from 0 to its largest value, in its own color', () => {
		expect(LegendState.entriesOf(sized([{ dotFill: 'red' }]))).toEqual([
			{
				type: 'size',
				channel: 'r',
				title: 'pop',
				domain: [0, 1600],
				range: [0, 10],
				color: 'red',
				filled: true
			}
		]);
	});

	test('rings take their stroke; dots in several colors take none; a fixed radius is no entry', () => {
		const [rings] = LegendState.entriesOf(sized([{ dotFill: 'none', dotStroke: 'teal' }]));
		expect(rings).toMatchObject({ color: 'teal', filled: false });
		const [mixed] = LegendState.entriesOf(sized([{ dotFill: 'red' }, { dotFill: 'blue' }]));
		expect(mixed).not.toHaveProperty('color');
		expect(LegendState.entriesOf({ markers: [{ type: 'dot', r: 4 }] })).toEqual([]);
	});

	test('scales.r pins the domain and range; sections reads it as a size section', () => {
		const legend = new LegendState();
		legend.register(
			'p',
			LegendState.entriesOf({
				...sized([{}]),
				scales: { r: { domain: [0, 2000], range: [2, 20] } }
			})
		);
		expect(legend.sections()).toEqual([
			{
				type: 'size',
				channel: 'r',
				title: 'Pop',
				domain: [0, 2000],
				range: [2, 20],
				color: undefined,
				filled: true
			}
		]);
	});
	test('the legend extension adjusts the size section under the name of its channel, `r`', () => {
		const legend = new LegendState();
		legend.register('p', LegendState.entriesOf(sized([{}])));
		expect(legend.sections({ r: { title: 'People' } })).toMatchObject([
			{ type: 'size', title: 'People' }
		]);
	});
});

describe('LegendState - dot shapes', () => {
	const rows = [{ region: 'B' }, { region: 'A' }, { region: 'B' }, { region: 'C' }];

	test("a scatter's series show in the shape its dots share, as outlines when they are rings", () => {
		const [entry] = LegendState.entriesOf({
			resolvedSeries: [{ name: 'A' }],
			colorForSeries: () => 'red',
			markers: [{ type: 'dot', styles: { dotSymbol: 'diamond', dotFill: 'none' } }]
		});
		expect(entry).toMatchObject({ type: 'series', mark: 'dot', symbol: 'diamond', filled: false });
	});

	test('a dot shaped by a field is a symbol entry: each category in order, by the scale', () => {
		const entries = LegendState.entriesOf({
			channels: { symbol: { source: 'region' } },
			markers: [
				{
					type: 'dot',
					data: rows,
					symbol: 'region',
					scales: { symbol: { range: ['star', 'cross'] } },
					styles: { dotFill: 'teal' }
				}
			]
		});
		expect(entries).toEqual([
			{
				type: 'symbol',
				channel: 'symbol',
				title: 'region',
				items: [
					{ name: 'B', symbol: 'star' },
					{ name: 'A', symbol: 'cross' },
					{ name: 'C', symbol: 'star' }
				],
				color: 'teal',
				filled: true
			}
		]);
		const legend = new LegendState();
		legend.register('p', entries);
		expect(legend.sections()).toMatchObject([{ type: 'symbol', title: 'Region', color: 'teal' }]);
	});

	test('a size entry takes the shape its dots share', () => {
		const [size] = LegendState.entriesOf({
			markers: [{ type: 'dot', data: [{ v: 4 }], r: 'v', styles: { dotSymbol: 'star' } }]
		});
		expect(size).toMatchObject({ type: 'size', symbol: 'star' });
	});
});

describe('LegendText - names as the legend shows them', () => {
	test('underscores and camel-case humps split words; lowercase but the first letter', () => {
		expect(LegendText.humanize('gdp_per_capita')).toBe('Gdp per capita');
		expect(LegendText.humanize('gdpPerCapita')).toBe('Gdp per capita');
		expect(LegendText.humanize('GDP_per_capita')).toBe('GDP per capita');
		expect(LegendText.humanize('female')).toBe('Female');
	});

	test('the levels of a series grouped by several are made words each', () => {
		expect(LegendText.humanize('Americas.Argentina')).toBe('Americas.Argentina');
		expect(LegendText.humanize('north_east.ruralArea')).toBe('North east.Rural area');
	});

	test('legend.pretty off shows names as they are', () => {
		expect(LegendText.of('gdp_per_capita', { legend: { pretty: false } } as never)).toBe(
			'gdp_per_capita'
		);
	});
});

describe('LegendState - the series section title', () => {
	const twoSeries = () => {
		const legend = new LegendState();
		legend.register('p', [
			{ type: 'series', name: 'A', color: 'red' },
			{ type: 'series', name: 'B', color: 'blue' }
		]);
		return legend;
	};
	const extra = {
		sections: [{ type: 'discrete' as const, title: 'Source', items: [{ name: 'x' }] }]
	};

	afterEach(() => resetConfiguration());

	test('alone, the series section has no title; beside other sections, `legend.seriesTitle`', () => {
		expect(twoSeries().sections()[0]).not.toHaveProperty('title');
		expect(twoSeries().sections(extra)[0]).toMatchObject({ title: 'Series' });
	});

	test('its text is configurable, and it can be turned off', () => {
		setConfiguration({ legend: { seriesTitle: { text: 'Grupos' } } });
		expect(twoSeries().sections(extra)[0]).toMatchObject({ title: 'Grupos' });
		setConfiguration({ legend: { seriesTitle: { enabled: false } } });
		expect(twoSeries().sections(extra)[0]).not.toHaveProperty('title');
	});
});

describe('LegendState - channels of any marker', () => {
	const rows = [
		{ t: 1, group: 'a', v: 10 },
		{ t: 2, group: 'b', v: 30 }
	];

	test('a numeric color channel is a continuous scale, titled by its field', () => {
		const [entry] = LegendState.entriesOf({
			markers: [
				{ type: 'area', data: rows, color: 'v', scales: { color: { scheme: ['red', 'blue'] } } }
			]
		});
		expect(entry).toEqual({
			type: 'scale',
			channel: 'color',
			title: 'v',
			min: 10,
			max: 30,
			scheme: ['red', 'blue']
		});
		const [named] = LegendState.entriesOf({
			markers: [{ type: 'area', data: rows, color: 'v', scales: { color: { scheme: 'warm' } } }]
		});
		expect(named).toMatchObject({ scheme: 'warm' });
	});

	test('a categorical color channel is one item per category, in the color the marker draws it', () => {
		const entries = LegendState.entriesOf({
			markers: [
				{ type: 'hull', data: rows, color: 'group', scales: { color: { scheme: ['red', 'blue'] } } }
			]
		});
		expect(entries).toMatchObject([
			{ type: 'mark', name: 'a', mark: 'area' },
			{ type: 'mark', name: 'b', mark: 'area' }
		]);
		const taken = LegendState.entriesOf({
			resolvedSeries: [{ name: 'a' }],
			markers: [{ type: 'hull', data: rows, color: 'group' }]
		});
		expect(taken.filter((e) => e.type === 'mark').map((e) => (e as { name: string }).name)).toEqual(
			['b']
		);
	});

	test('a numeric opacity channel is one color fading across its range', () => {
		const [entry] = LegendState.entriesOf({
			markers: [{ type: 'rect', data: rows, opacity: 'v', fill: 'teal' }]
		});
		expect(entry).toMatchObject({ type: 'opacity', title: 'v', min: 10, max: 30, color: 'teal' });
		const legend = new LegendState();
		legend.register('p', [entry]);
		expect(legend.sections()).toMatchObject([
			{
				type: 'continuous',
				title: 'V',
				min: 10,
				max: 30,
				colorMin: 'teal',
				opacity: [expect.any(Number), expect.any(Number)]
			}
		]);
	});

	test('a plot hands over its own color and opacity domains', () => {
		const entries = LegendState.entriesOf({ colorDomain: [0, 5], opacityDomain: [1, 2] });
		expect(entries.map((e) => e.type)).toEqual(['scale', 'opacity']);
	});

	test('size and shape channels read from any marker, not only dots', () => {
		const entries = LegendState.entriesOf({
			markers: [
				{ type: 'trail', data: rows, r: 'v' },
				{ type: 'image', data: rows, symbol: 'group' }
			]
		});
		expect(entries.map((e) => e.type)).toEqual(['size', 'symbol']);
	});

	test('plots drawing the same ramp share one section; different ramps do not', () => {
		const legend = new LegendState();
		legend.register('p1', LegendState.entriesOf({ colorDomain: [0, 5] }));
		legend.register('p2', LegendState.entriesOf({ colorDomain: [0, 5] }));
		expect(legend.sections()).toHaveLength(1);
		legend.register('p3', LegendState.entriesOf({ colorDomain: [0, 9] }));
		expect(legend.sections()).toHaveLength(2);
	});
});

describe('LegendState - adjusting the automatic sections', () => {
	const rows = [
		{ v: 1, w: 5, group: 'a' },
		{ v: 9, w: 7, group: 'b' }
	];
	const register = (legend: LegendState) =>
		legend.register(
			'p',
			LegendState.entriesOf({
				resolvedSeries: [{ name: 'a' }, { name: 'b' }],
				colorForSeries: (name) => `c-${name}`,
				markers: [
					{ type: 'rect', data: rows, color: 'v' },
					{ type: 'area', data: rows, color: 'w' }
				]
			})
		);

	test('a channel key adjusts its section', () => {
		const legend = new LegendState();
		register(legend);
		const [series, v] = legend.sections({
			series: { columns: 3 },
			color: { match: 'v', format: (n) => `<${n}>` }
		});
		expect(series).toMatchObject({ type: 'discrete', columns: 3 });
		expect(v).toMatchObject({ type: 'continuous', title: 'V' });
		expect((v as ContinuousLegendSection).format!(1, String)).toBe('<1>');
	});

	test('an entry without match adjusts every section of its channel', () => {
		const legend = new LegendState();
		register(legend);
		const sections = legend.sections({ color: { width: 99 } });
		expect(
			sections.filter((s) => s.type === 'continuous').map((s) => (s as { width?: number }).width)
		).toEqual([99, 99]);
	});

	test('only the first interactive ramp drives the legend range', () => {
		const legend = new LegendState();
		register(legend);
		const ramps = legend
			.sections({ color: { interactive: { enabled: true } } })
			.filter((s) => s.type === 'continuous');
		expect(
			ramps.map((s) => (s as { interactive?: { enabled?: boolean } }).interactive?.enabled)
		).toEqual([true, false]);
	});

	test('`color` adjusts the series of a categorical color, and `series` wins over it', () => {
		const legend = new LegendState();
		legend.register(
			'p',
			LegendState.entriesOf({
				resolvedSeries: [{ name: 'a' }, { name: 'b' }],
				colorForSeries: (n) => `c-${n}`
			})
		);
		const [byColor] = legend.sections({
			color: { title: 'Group', interactive: { enabled: true } }
		});
		expect(byColor).toMatchObject({
			type: 'discrete',
			title: 'Group',
			interactive: { enabled: true }
		});
		const [both] = legend.sections({ color: { title: 'Group' }, series: { title: 'Mine' } });
		expect(both).toMatchObject({ title: 'Mine' });
	});
});

describe('LegendState - leaving a section off', () => {
	const rows = [
		{ v: 1, group: 'a' },
		{ v: 9, group: 'b' }
	];
	const register = (legend: LegendState) =>
		legend.register(
			'p',
			LegendState.entriesOf({
				resolvedSeries: [{ name: 'a' }, { name: 'b' }],
				colorForSeries: (name) => `c-${name}`,
				markers: [{ type: 'rect', data: rows, color: 'v' }]
			})
		);

	test('`series.enabled: false` drops the series section and keeps the others', () => {
		const legend = new LegendState();
		register(legend);
		expect(legend.sections().map((s) => s.type)).toEqual(['discrete', 'continuous']);
		expect(legend.sections({ series: { enabled: false } }).map((s) => s.type)).toEqual([
			'continuous'
		]);
	});

	test('the series section loses its title along with its neighbours', () => {
		const legend = new LegendState();
		register(legend);
		const [only] = legend.sections({ series: { enabled: false } });
		expect(only).toMatchObject({ type: 'continuous', title: 'V' });
	});

	test('any channel key can leave its section off, and `enabled: true` keeps it', () => {
		const legend = new LegendState();
		register(legend);
		expect(legend.sections({ color: { enabled: false, match: 'v' } }).map((s) => s.type)).toEqual([
			'discrete'
		]);
		expect(legend.sections({ series: { enabled: true } }).map((s) => s.type)).toEqual([
			'discrete',
			'continuous'
		]);
	});

	test('an extra section can be switched off too', () => {
		const legend = new LegendState();
		register(legend);
		const sections = legend.sections({
			sections: [{ type: 'discrete', enabled: false, items: [{ name: 'x' }] }]
		});
		expect(sections.map((s) => s.type)).toEqual(['discrete', 'continuous']);
	});
});

describe('LegendState - removing items', () => {
	const register = (legend: LegendState) =>
		legend.register('p', [
			{ type: 'series', name: 'base', color: 'c-base' },
			{ type: 'mark', name: 'A', color: 'c-a' },
			{ type: 'mark', name: 'B', color: 'c-b' }
		]);
	const names = (legend: LegendState, extension?: Parameters<LegendState['sections']>[0]) =>
		legend
			.sections(extension)
			.flatMap((s) => (s.type === 'discrete' ? s.items.map((item) => item.name) : []));

	test('an item named in `removeItems` is left out, the rest stay in order', () => {
		const legend = new LegendState();
		register(legend);
		expect(names(legend)).toEqual(['base', 'A', 'B']);
		expect(names(legend, { removeItems: ['base'] })).toEqual(['A', 'B']);
		expect(names(legend, { removeItems: ['A', 'B'] })).toEqual([]);
	});

	test('a name nothing carries is ignored, and added items are never removed', () => {
		const legend = new LegendState();
		register(legend);
		expect(names(legend, { removeItems: ['nothing'] })).toEqual(['base', 'A', 'B']);
		expect(names(legend, { items: [{ name: 'extra' }], removeItems: ['base', 'extra'] })).toEqual([
			'A',
			'B',
			'extra'
		]);
	});

	test('a lone series with its marks removed shows no section; a lone mark does', () => {
		const legend = new LegendState();
		register(legend);
		expect(names(legend, { removeItems: ['A', 'B'] })).toEqual([]);
		expect(names(legend, { removeItems: ['base', 'B'] })).toEqual(['A']);
	});
});

describe('LegendState - decorative markers', () => {
	const plot = (rule: Record<string, unknown>) => ({
		resolvedSeries: [{ name: 'a' }],
		colorForSeries: () => 'teal',
		markers: [
			{ type: 'rule', ...rule },
			{ type: 'dot', series: 'a' }
		]
	});

	test('a marker that is `legend: false` does not give the series its symbol', () => {
		const [line] = LegendState.entriesOf(plot({}) as never);
		expect(line).toMatchObject({ type: 'series', mark: 'line' });
		const [dot] = LegendState.entriesOf(plot({ legend: false }) as never);
		expect(dot).toMatchObject({ type: 'series', mark: 'dot' });
	});
});

describe('LegendState - narrowing the range from code', () => {
	const style = {
		mode: 'rescale' as const,
		disabledStyle: { opacity: 0.2 },
		domain: [0, 100] as [number, number]
	};

	test('sets the range with the mode and look of the interactive section', () => {
		const legend = new LegendState();
		legend.narrowing = style;
		legend.setRange([20, 60]);
		expect(legend.range).toEqual({
			min: 20,
			max: 60,
			mode: 'rescale',
			disabledStyle: { opacity: 0.2 }
		});
	});

	test('without a section it filters, dimming by the configured opacity', () => {
		const legend = new LegendState();
		legend.setRange([20, 60]);
		expect(legend.range).toMatchObject({ min: 20, max: 60, mode: 'filter' });
		expect(typeof legend.range?.disabledStyle.opacity).toBe('number');
	});

	test('a mode given wins over the section', () => {
		const legend = new LegendState();
		legend.narrowing = style;
		legend.setRange([20, 60], 'filter');
		expect(legend.range?.mode).toBe('filter');
	});

	test('bounds given the wrong way round still read low to high', () => {
		const legend = new LegendState();
		legend.setRange([60, 20]);
		expect(legend.range).toMatchObject({ min: 20, max: 60 });
	});

	test('null, or the whole ramp, is no narrowing', () => {
		const legend = new LegendState();
		legend.narrowing = style;
		legend.setRange([20, 60]);
		legend.setRange(null);
		expect(legend.range).toBeNull();
		legend.setRange([20, 60]);
		legend.setRange([-10, 150]);
		expect(legend.range).toBeNull();
	});

	test('bounds that are not numbers leave the range as it was', () => {
		const legend = new LegendState();
		legend.setRange([20, 60]);
		legend.setRange([Number.NaN, 80]);
		legend.setRange([10, Number.POSITIVE_INFINITY]);
		expect(legend.range).toMatchObject({ min: 20, max: 60 });
	});
});
