import type { Meta, StoryObj } from '@storybook/svelte-vite';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';

// ── Meta ──────────────────────────────────────────────────────────────────────
// Where people live and where they work, by year: a link each from where a person lives to where they work, as many
// people (in thousands) as make that trip. Its rows are the links of every year, which a timeline steps through and
// a facet lays out side by side.

const meta = {
	title: 'Plots/Flow/SankeyPlot/Timeline',
	component: SankeyPlot,
	tags: ['autodocs'],
	args: {
		width: 940,
		height: 460
	},
	argTypes: {
		width: { control: { type: 'range', min: 320, max: 940, step: 20 } },
		height: { control: { type: 'range', min: 280, max: 700, step: 20 } },
		data: { control: false },
		timeline: { control: false },
		facet: { control: false }
	},
	parameters: {
		docs: { source: { name: 'SankeyPlot' } }
	}
} satisfies Meta<typeof SankeyPlot>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Invented figures that grow over the years, the trips to the capital's neighbour faster than the rest. */
const TRIPS = [2003, 2010, 2017, 2025].flatMap((year) => {
	const grown = (base: number, rate: number) => Math.round(base * (1 + rate * (year - 2003)));
	return [
		{ year, home: 'CABA', work: 'CABA', people: grown(1200, 0.01) },
		{ year, home: 'CABA', work: 'GBA', people: grown(300, 0.03) },
		{ year, home: 'GBA', work: 'CABA', people: grown(1400, 0.02) },
		{ year, home: 'GBA', work: 'GBA', people: grown(2600, 0.015) },
		{ year, home: 'Interior', work: 'CABA', people: grown(100, 0.04) }
	];
});

const BASE = {
	data: TRIPS,
	columns: ['home', 'work'],
	value: 'people'
};

// ── Stories ───────────────────────────────────────────────────────────────────

/** A timeline over the years: each step is the sankey of that year's links. */
export const OverTime: Story = {
	args: { ...BASE, timeline: { accessor: 'year' } }
};

/** A facet by year: one sankey per year, two to a row. */
export const ByYear: Story = {
	args: { ...BASE, width: 940, height: 520, facet: { by: 'year', columns: 2 } }
};

/** The same, with the columns running down the plot. Every year's values share the scale along x. */
export const VerticalOverTime: Story = {
	args: {
		...BASE,
		height: 560,
		timeline: { accessor: 'year' },
		styles: { orientation: 'vertical' }
	}
};
