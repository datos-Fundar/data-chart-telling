import type { Meta, StoryObj } from '@storybook/svelte-vite';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';
import { INCOME_PATHS } from '$datasets';

// ── Meta ──────────────────────────────────────────────────────────────────────

type Link = { strand?: Record<string, unknown> };

/** The links of the strands `picked` chooses, painted over the rest, which stay neutral. */
const painting = (picked: (link: Link) => boolean) => ({
	nodes: { width: 10, fill: '#b5b49b' },
	links: {
		fill: (link: Link) => (picked(link) ? '#e31a1c' : '#c8c7b3'),
		front: picked,
		fillOpacity: 0.8
	},
	arrangement: { order: 'input' as const }
});

const climbed = (link: Link) =>
	link.strand?.['1990'] !== 'High' && link.strand?.['2020'] === 'High';

const meta = {
	title: 'Plots/Flow/AlluvialPlot',
	component: SankeyPlot,
	tags: ['autodocs'],
	args: {
		width: 940,
		height: 480,
		data: INCOME_PATHS,
		columns: ['1990', '2000', '2010', '2020'],
		strands: true,
		value: 'countries',
		legend: false,
		styles: painting(climbed)
	},
	argTypes: {
		width: { control: { type: 'range', min: 320, max: 940, step: 20 } },
		height: { control: { type: 'range', min: 280, max: 700, step: 20 } },
		data: { control: false },
		columns: { control: false },
		styles: { control: false }
	},
	parameters: {
		docs: {
			source: { name: 'SankeyPlot' },
			description: {
				component:
					"There is no `AlluvialPlot` component: an alluvial diagram is a `SankeyPlot` of a table's `columns` with `strands`, where `styles.links.fill` paints the strands that went through something, `styles.links.front` draws them over the rest, and the rest stay in a neutral color. These stories show the common cases; every other option of a sankey works the same, so see the `SankeyPlot` stories for more."
			}
		}
	}
} satisfies Meta<typeof SankeyPlot>;

export default meta;
type Story = StoryObj<typeof meta>;

// ── Stories ───────────────────────────────────────────────────────────────────

/**
 * The World Bank's income groups of the 174 countries classified in 1990, 2000, 2010 and 2020. `strands` keeps
 * the path of each country through the columns, and a link's `strand` holds the group it was in at each: here
 * the strands of the countries that reached high income are painted along their whole path, and drawn over the
 * rest. Links of the same look between two groups are drawn as one.
 */
export const Default: Story = {};

/** The strand painted can be any other: here the countries that fell back a group by 2020. */
export const FellBack: Story = {
	args: {
		styles: painting((link) => {
			const order = ['Low', 'Lower middle', 'Upper middle', 'High'];
			const [a, b] = [link.strand?.['2010'], link.strand?.['2020']].map((group) =>
				order.indexOf(String(group))
			);
			return a >= 0 && b >= 0 && b < a;
		})
	}
};

/** Or the ones that were in a group at one moment: here the low-income countries of 1990. */
export const ThroughANode: Story = {
	args: { styles: painting((link) => link.strand?.['1990'] === 'Low') }
};

/** The same plot as `Default`, with a tooltip, and a hovered ribbon lighting its whole strand. */
export const WithTooltip: Story = {
	args: { tooltip: {}, markers: [{ type: 'hover' }] }
};
