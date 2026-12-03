<script lang="ts">
	import { SankeyPlot } from '@fundar/data-chart-telling';
	import { INCOME_PATHS } from './datasets';

	const climbed = (link: { strand?: Record<string, unknown> }) =>
		link.strand?.['1990'] !== 'High' && link.strand?.['2020'] === 'High';
</script>

<!-- An alluvial diagram: a sankey of a table's columns in strands, those of the countries that reached high income painted along their path. -->
<SankeyPlot
	width={760}
	height={440}
	data={INCOME_PATHS}
	columns={['1990', '2000', '2010', '2020']}
	strands
	value="countries"
	legend={false}
	styles={{
		nodes: { width: 10, fill: '#b5b49b' },
		links: {
			fill: (link) => (climbed(link) ? '#e31a1c' : '#c8c7b3'),
			front: climbed,
			fillOpacity: 0.8
		},
		arrangement: { order: 'input' }
	}}
/>
