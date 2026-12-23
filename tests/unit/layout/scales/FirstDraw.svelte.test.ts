import { render } from 'vitest-browser-svelte';
import { describe, test, expect, vi, afterEach } from 'vitest';
import LinePlot from '$lib/plots/evolution/line/Plot.svelte';
import { waitForSvg } from '../../plots/_helpers/svg';

const ROWS = [2019, 2020, 2021, 2022, 2023].map((year, i) => ({ year, value: 10 + i * 5 }));

/** Every `name="value"` with a `NaN` in it that reaches the DOM, on any draw: the browser logs each one. */
function watchNaN(): string[] {
	const seen: string[] = [];
	const set = Element.prototype.setAttribute;
	vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (
		this: Element,
		name: string,
		value: string
	) {
		if (String(value).includes('NaN')) seen.push(`<${this.tagName}> ${name}="${value}"`);
		set.call(this, name, value);
	});
	return seen;
}

describe('The first draw of an axis with edge ticks', () => {
	afterEach(() => vi.restoreAllMocks());

	test('writes no NaN while the plot still has no domain', async () => {
		const seen = watchNaN();
		const { container } = await render(LinePlot, {
			width: 600,
			height: 300,
			data: ROWS,
			x: 'year',
			y: 'value'
		} as never);
		await waitForSvg(container);
		await vi.waitFor(() => expect(container.textContent).toContain('2023'));
		expect(seen).toEqual([]);
	});
});
