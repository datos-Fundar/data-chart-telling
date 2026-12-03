import type { Meta, StoryObj } from '@storybook/svelte-vite';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';
import { TITANIC_COUNTS } from '$datasets';

// ── Meta ──────────────────────────────────────────────────────────────────────

const meta = {
	title: 'Plots/Flow/ParallelSetsPlot',
	component: SankeyPlot,
	tags: ['autodocs'],
	args: {
		width: 940,
		height: 480,
		data: TITANIC_COUNTS,
		columns: ['class', 'age', 'sex', 'survived'],
		value: 'count',
		color: 'class',
		styles: { nodes: { width: 8, padding: 6 }, links: { fillOpacity: 0.6 } }
	},
	argTypes: {
		width: { control: { type: 'range', min: 320, max: 940, step: 20 } },
		height: { control: { type: 'range', min: 280, max: 700, step: 20 } },
		data: { control: false },
		columns: { control: false },
		color: { control: false },
		styles: { control: false }
	},
	parameters: {
		docs: {
			source: { name: 'SankeyPlot' },
			description: {
				component:
					"There is no `ParallelSetsPlot` component: parallel sets are a `SankeyPlot` of a table's `columns`, with thin nodes and links colored by one of the table's fields. These stories show the common cases; every other option of a sankey (series, scales, styles, segments, markers, tooltip) works the same, so see the `SankeyPlot` stories for more."
			}
		}
	}
} satisfies Meta<typeof SankeyPlot>;

export default meta;
type Story = StoryObj<typeof meta>;

// ── Stories ───────────────────────────────────────────────────────────────────

/**
 * The classic Titanic dataset: the 2,201 people aboard, by class, age group, sex and whether they survived. A
 * `SankeyPlot` of the table's `columns`, with thin nodes (`styles.nodes.width`) and `color` naming the field every
 * ribbon takes.
 */
export const Default: Story = {};

/** `color` can name any column: here the ribbons follow whether each person survived. */
export const ColoredByOutcome: Story = {
	args: { color: 'survived' }
};

/** The columns run in the order given, so the same table reads from another question first. */
export const OtherOrder: Story = {
	args: { columns: ['sex', 'class', 'survived'], color: 'sex' }
};

/** The same plot as `ColoredByOutcome`, with a tooltip naming a ribbon's ends and what it carries, and the hovered one standing out. */
export const WithTooltip: Story = {
	args: { ...ColoredByOutcome.args, tooltip: {}, markers: [{ type: 'hover' }] }
};
