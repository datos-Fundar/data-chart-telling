import type { AnyRowContext, PlotRowContext, RowFunction } from '$lib/types/layout/context';
import type { AreaStyle, DirectedInsetStyle, PerRow } from '$lib/types/plots/styling';
import type { AxisValue } from '$lib/types/layout/mapping';
import type { CommonMarkerConfigWithColor } from '$lib/types/markers/channels/commonMarkerConfigWithColor';
import type { CommonMarkerConfigWithArea } from '$lib/types/markers/channels/commonMarkerConfigWithArea';

type Channel<TContext extends PlotRowContext> = AxisValue | RowFunction<AxisValue, TContext>;

/**
 * A band per row that flows along x, from `x1` to `x2` (or along y, see `orientation`): it leaves with its edges at `y1` and `y2` and arrives
 * with them at `y3` and `y4` (`y1` and `y2` again when unset). On a band axis it leaves from the far edge of
 * `x1`'s band and arrives at the near edge of `x2`'s, so it joins the bars on either side. Its `color` and
 * `opacity` channels fill the ribbons by a value of their rows, and name them on the plot's legend; unset, they
 * take the plot's own.
 */
export type RibbonMarkerConfig<TContext extends PlotRowContext = AnyRowContext> = {
	type: 'ribbon';
	x1?: Channel<TContext>;
	x2?: Channel<TContext>;
	y1?: Channel<TContext>;
	y2?: Channel<TContext>;
	y3?: Channel<TContext>;
	y4?: Channel<TContext>;
	/** The edges where a ribbon that flows along y arrives: `x1` and `x2` again when unset. */
	x3?: Channel<TContext>;
	x4?: Channel<TContext>;
	/**
	 * The way it flows. `'horizontal'` (the default) goes along x, from `x1` to `x2`, its edges across y. `'vertical'`
	 * goes along y, from `y1` to `y2`, leaving between `x1` and `x2` and arriving between `x3` and `x4`.
	 */
	orientation?: 'horizontal' | 'vertical';
	/** How far in from each end (0-1) the edges' curves bend: `0.5` meets at the middle, `0` is a straight band. */
	curvature?: number;
	/**
	 * `insetStart`/`insetEnd` pull each end in by that many pixels along the flow. `fill` and `stroke` take a gradient
	 * as well as a color.
	 */
	styles?: PerRow<AreaStyle & DirectedInsetStyle, TContext>;
} & Omit<CommonMarkerConfigWithColor<TContext> & CommonMarkerConfigWithArea<TContext>, 'x' | 'y'>;
