import type { Meta, StoryObj } from '@storybook/svelte-vite';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';
import type { SegmentsConfig } from '$lib/types/plots/props';
import type { SankeySegmentStyle } from '$lib/types/plots/segments/common';
import { PENGUIN_COUNTS_BY_SEX } from '$datasets';

// ── Meta ──────────────────────────────────────────────────────────────────────
// A sankey's segments restyle its `nodes`, its `links` or both. A key is a series, a node's label, the path of a
// link (`'source.target'`) or `default`; `areas` take a range of columns on x.

const meta = {
	title: 'Plots/Flow/SankeyPlot/Segments',
	component: SankeyPlot,
	tags: ['autodocs'],
	args: {
		width: 940,
		height: 460,
		data: PENGUIN_COUNTS_BY_SEX,
		columns: ['species', 'island', 'sex'],
		value: 'count'
	},
	argTypes: {
		width: { control: { type: 'range', min: 320, max: 940, step: 20 } },
		height: { control: { type: 'range', min: 280, max: 700, step: 20 } },
		data: { control: false },
		segments: { control: false }
	},
	parameters: {
		docs: { source: { name: 'SankeyPlot' } }
	}
} satisfies Meta<typeof SankeyPlot>;

export default meta;
type Story = StoryObj<typeof meta>;

// ── Stories ───────────────────────────────────────────────────────────────────

/** Highlight one series: `default` fades every link, and the series' own segment, which wins over it, keeps its links. */
export const HighlightASeries: Story = {
	args: {
		segments: {
			default: [{ styles: { links: { fillOpacity: 0.15 } } }],
			Adelie: [{ styles: { links: { fillOpacity: 0.8 } }, legend: 'Highlighted' }]
		} satisfies SegmentsConfig<SankeySegmentStyle>
	}
};

/** A `'source.target'` key restyles one link. */
export const OneLink: Story = {
	args: {
		segments: {
			'Adelie.Dream': [{ styles: { links: { fill: '#ef4444', fillOpacity: 0.9 } } }]
		} satisfies SegmentsConfig<SankeySegmentStyle>
	}
};

/** `areas` take a range of columns, in their order: their nodes, and the links with both ends in them. */
export const Columns: Story = {
	args: {
		segments: {
			default: [
				{ styles: { nodes: { fillOpacity: 0.3 }, links: { fillOpacity: 0.12 } } },
				{
					areas: [{ x: { from: 'island', to: 'sex' } }],
					styles: { nodes: { fillOpacity: 1 }, links: { fillOpacity: 0.65 } }
				}
			]
		} satisfies SegmentsConfig<SankeySegmentStyle>
	}
};

/** While a field of the links is the series, a node's label as a key restyles that node. */
export const NodeWhileLinksAreTheSeries: Story = {
	args: {
		columns: ['species', 'island'],
		color: 'sex',
		segments: {
			Dream: [{ styles: { nodes: { fill: '#ef4444' } } }]
		} satisfies SegmentsConfig<SankeySegmentStyle>
	}
};

/**
 * `styles.values` writes the labels as on any plot: here `replace` swaps a name, and `maxWidth` cuts the ones
 * wider than it.
 */
export const LabelsReplacedAndCut: Story = {
	args: {
		styles: { values: { replace: { Torgersen: 'Torg.' }, maxWidth: 55 } }
	}
};
