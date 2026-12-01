import type { MarkerLabelConfig } from '$lib/types/markers/labels/common';
import type { BoxLabelConfig } from '$lib/types/markers/labels/box';
import type { PointLabelConfig } from '$lib/types/markers/labels/point';
import type {
	AreaEdgeLabelConfig,
	PageEdge,
	PathLabelConfig,
	PlotEdge,
	RimLabelConfig,
	StrokeLabelConfig,
	ValueEdge
} from '$lib/types/markers/labels/path';
import type { FontStyle, StrokeStyle } from '$lib/types/plots/styling';
import type { NumberDisplay } from '$lib/types/layout/numbers';
import type { TextDisplay } from '$lib/types/layout/texts';
import type { PlotRowContext } from '$lib/types/layout/context';

/**
 * Which of a group's rows get a value label: its first or last, or the one
 * with the lowest or highest value (read on the plot's value axis). The group
 * is each plot's own: a series for a line or an area, a category for the
 * plots that join several series' dots.
 */
export type ValueSelect = 'first' | 'last' | 'min' | 'max';

/**
 * Controls if and how value labels are rendered on a plot, drawn as a `text`
 * marker over the rows the plot itself draws (after its own `transforms`):
 * one at the end of each series on a line or area plot, one per bar on a bar,
 * pyramid or histogram plot, one per point on a scatter plot and one per cell
 * on a heatmap. `layout` and its options place them as a marker's `label` would (each
 * plot kind takes the layouts its shapes do, with defaults of its own for each);
 * `fontStyle` (`fill`, `fontSize`, `lineHeight`, `rotate`, `class`, …) styles
 * the text, never where it sits - mirrors {@link DeltaConfig}'s
 * `fontStyle`/`strokeStyle` split, so label text and connector-line styling
 * never mix into one flat bag of props.
 */
/** The options of a label that place it, as `styles.values` takes them: its `layout` optional, the kind's by default. */
type LayoutKey = 'anchor' | 'edge' | 'side' | 'offset' | 'gap';
export type ValueLayoutOf<TLabel> = TLabel extends { layout?: infer TLayout }
	? Pick<TLabel, Extract<keyof TLabel, LayoutKey>> & { layout?: TLayout }
	: never;

/**
 * `TStyles` with its `values` taking only the labels of `TLabel` - the layouts a plot kind's shapes write - and, on a
 * kind whose rows have several values, the `TPart`s it can label; its `format` reads `TContext`, what the kind
 * knows of a row.
 */
export type WithValues<
	TStyles,
	TLabel extends MarkerLabelConfig,
	TPart extends string = 'value',
	TContext extends PlotRowContext = PlotRowContext,
	TExtra extends object = object
> = Omit<TStyles, 'values'> & {
	values?: ValuesStyle<TLabel, TPart, TContext> & TExtra;
};

/** What the plot kinds that write a name beside a value (a sankey's node, a treemap's tile) add to `styles.values`. */
export type NamedValues = {
	/** The widest a name is written, in px: a longer one is cut short with an ellipsis, and the value stays whole. */
	maxNameWidth?: number;
};

/**
 * A label that writes a name beside its value, as a plot kind hands it to `label()`: both as they are, for it to
 * swap (`replace`), cut (`maxNameWidth`, `maxWidth`) and join. `between` is what goes between them: a line break in
 * a `'box'` layout, a space else.
 */
export type LabelParts = { name: string; value: string; between?: string };

export type ValuesStyle<
	TLabel extends MarkerLabelConfig = MarkerLabelConfig,
	TPart extends string = string,
	TContext extends PlotRowContext = PlotRowContext
> = ValuesOptions<TContext> &
	ValueLayoutOf<TLabel> & { parts?: ValueParts<TPart, TLabel, TContext> };

/** What a part's own label sets, over the plot's: where it sits and its text. */
export type ValuePartOptions<
	TLabel = MarkerLabelConfig,
	TContext extends PlotRowContext = PlotRowContext
> = Omit<ValueLayoutOf<TLabel>, 'layout'> & Pick<ValuesOptions<TContext>, 'format'>;

/**
 * The parts of each row a plot kind with several values per row labels - a box's `median`, a bullet's `target`: a
 * list of them, or a record turning each on (`true`) or setting its own options.
 */
type ValueParts<
	TPart extends string,
	TLabel = MarkerLabelConfig,
	TContext extends PlotRowContext = PlotRowContext
> = TPart[] | Partial<Record<TPart, boolean | ValuePartOptions<TLabel, TContext>>>;

/** A value label's text style, without what places it: the layout's options do that. */
export type ValuesFontStyle = Omit<FontStyle, 'textAnchor' | 'lineAnchor' | 'dx' | 'dy'>;

type ValuesOptions<TContext extends PlotRowContext = PlotRowContext> = NumberDisplay &
	TextDisplay & {
		/** Whether the labels are drawn. Setting any other option of them turns them on; off by default, except on a heatmap. */
		show?: boolean;
		/**
		 * Which rows of each group are labelled: one selector, or a list of them (a
		 * row picked by any is labelled) - see {@link ValueSelect}. Each plot has its
		 * own default: a line or an area labels its series' last point, the plots
		 * that join dots label them all.
		 */
		select?: ValueSelect | ValueSelect[];
		/** Labels only the rows of these series, by name. Defaults to every series. */
		series?: string | string[];
		/**
		 * The labels' color: `'series'` writes each in its series' color, any other
		 * CSS color writes them all in it. `fontStyle.fill` wins when it is set.
		 */
		color?: 'series' | (string & {});
		/**
		 * A label's text, in place of the value as `decimals`, `prefix`, `suffix` and `signDisplay` write it: from
		 * `context`, what the plot knows of the labelled row - the `value` the label writes (on a plot whose rows have
		 * several, the one of its `part`), its `series`, `x`, `y`, whatever its kind works out (a tile's `share`, a box's
		 * `median`) and, where the label has one, the `row` itself (see {@link PlotRowContext}) - and `number`, which
		 * writes a value as those fields ask.
		 */
		format?: (context: TContext & { value: number }, number: (value: number) => string) => string;
		/** Hovering a label dims every other series, like toggling them off in the legend. */
		hoverIsolate?: boolean;
		/** The text's look; where it sits is the layout's (`side`, `gap`, `offset`...). */
		fontStyle?: ValuesFontStyle;
		/** The connectors a line or area plot routes back from labels that had to move apart. */
		strokeStyle?: StrokeStyle;
	};

/** The labels a plot of bars writes on them: in each, along an edge (its `tip` too) or beside a point of it. */
export type BarValueLabel =
	| BoxLabelConfig
	| PathLabelConfig<PageEdge | PlotEdge | ValueEdge>
	| PointLabelConfig;

/** The labels a plot of boxes with no value direction (a heatmap's cells, a histogram's bins) writes on them. */
export type CellValueLabel =
	| BoxLabelConfig
	| PathLabelConfig<PageEdge | PlotEdge>
	| PointLabelConfig;

/** The labels a plot of lines writes: beside its points, or along its lines. */
export type LineValueLabel = PointLabelConfig | StrokeLabelConfig;

/** The labels a plot of areas writes: beside its points, or along their top or bottom edge. */
export type AreaValueLabel = PointLabelConfig | AreaEdgeLabelConfig;

/** The labels a plot of dots writes: beside them, or around their rim. */
export type DotValueLabel = PointLabelConfig | RimLabelConfig;
