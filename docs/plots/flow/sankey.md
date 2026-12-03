# SankeyPlot

Part of [Plots](../../plots.md).

Flows between nodes that stand in columns: each node is a bar whose length is the value through it, and each link a ribbon whose thickness is the value it carries. The plot places the nodes with its own flow arrangement and draws them as `bar` and `ribbon` markers, over hidden axes: `x` is the columns, `y` the values.

## Data

`data` is always rows, in one of two shapes.

- Links: a row per link, with `from`, `to` and `value` (the `source`, `target` and `value` fields by default). Every id they name is a node; `nodes: { data, id, label, column }` gives the ones that carry more than an id. A node without a `column` stands in the column of its depth.
- A table: `columns` names the fields to read left to right, and the plot makes a node of each value of each, and a link between the values of every two neighbouring columns that share rows, as thick as their summed `value` (one per row when unset).

`color` is what the [legend](../../legend.md) lists:

- `'source'` (the default): the nodes, and each link takes the color of the node it leaves
- `'target'`: the nodes, and each link takes the color of the node it reaches
- a field: the links, kept apart by its values, with the nodes in a neutral color; with a table it can be one of its `columns`

`grouping` keeps the links of each of its values apart without coloring them, and `opacity` fades them by a field.

`strands` (a table's only) keeps a link per distinct path through the `columns`, so each link belongs to one strand: the context of a link carries `strand`, the value of each column along its path. Hovering a link lights its whole strand.

## Style

- `styles.nodes`: an area's style, and `width` and `padding` in px
- `styles.links`: an area's style, `fill` (`'source'`, `'target'`, `'gradient'`, a color or a function of the link's context) and `curvature` (0 to 1)
- `styles.orientation`: `'horizontal'` (the default) or `'vertical'`
- `styles.arrangement`: `columns` sets their order and `order` the one of the nodes in each (`'auto'` or `'input'`)

## Parallel sets

There is no `ParallelSetsPlot`: parallel sets are a sankey of a table's `columns`, with thin nodes and ribbons that keep the color of one of the table's fields all the way across.

<!-- example: examples/ParallelSets.svelte -->

```svelte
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
```

<!-- /example -->

![Parallel sets of the Titanic's people by class, age, sex and outcome, colored by outcome](../../images/parallel-sets.png)

- `columns` are the dimensions, in the order they are drawn; every ribbon is a group of rows.
- `color` names a field of the table, one of the `columns` or not (here the last). The links of each pair of columns are split by it, so a ribbon never mixes two values of it.
- `styles.nodes.width` makes the nodes as thin as a line, and `styles.nodes.padding` the room left between them.
- Everything else of a sankey applies: [segments](../../styles-and-segments.md), `tooltip`, a `hover` marker with `related`, a [timeline](../../timeline.md) or [facets](../../facets.md).

## Alluvial

There is no `AlluvialPlot`: an alluvial diagram is a sankey of a table's `columns` with `strands`, where `styles.links.fill` paints the strands that went through something and leaves the rest in a neutral color, drawn under them.

<!-- example: examples/Alluvial.svelte -->

```svelte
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
```

<!-- /example -->

![An alluvial diagram of the World Bank's income groups in 1990, 2000, 2010 and 2020, the strands of the countries that reached high income painted red](../../images/alluvial.png)

- `columns` are the moments (or any ordered dimensions) the strands cross, and each row of the table is a path through them, with how many countries (or whatever `value` counts) took it.
- `strands` keeps every path apart through the plot, instead of one link per pair of values. Where the links between two nodes look alike (same fill, `front` and fields), they are drawn as one ribbon as thick as all of them; its `strand` holds the columns they agree on.
- `styles.links.fill` is a function of the link's context: `link.strand` holds the path's value in each column, so `link.strand['2020'] === 'High'` picks the strands that end in high income.
- `styles.links.front` picks the links drawn over the rest, so the painted strands are never hidden by the neutral ones.
- `styles.nodes.fill` and a neutral link color give the muted look; `legend: false` drops the list of nodes.
