<script lang="ts">
	import { SankeyPlot } from '@fundar/data-chart-telling';
	import { TITANIC_COUNTS } from './datasets';
</script>

<!-- Parallel sets: a sankey of a table's columns, with thin nodes and every ribbon colored by a field. -->
<SankeyPlot
	width={760}
	height={440}
	data={TITANIC_COUNTS}
	columns={['class', 'age', 'sex', 'survived']}
	value="count"
	color="survived"
	styles={{
		nodes: { width: 8, padding: 6 },
		links: { fillOpacity: 0.6 }
	}}
/>
