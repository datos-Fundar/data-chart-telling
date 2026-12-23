import { render } from 'vitest-browser-svelte';
import { describe, test, expect, vi } from 'vitest';
import BarPlot from '$lib/plots/ranking/bar/Plot.svelte';
import { waitForSvg } from '../../plots/_helpers/svg';

const ROWS = ['A', 'B', 'C', 'D'].map((cat, i) => ({ cat, value: [50, 90, 30, 70][i] }));
const props = { width: 500, data: ROWS, x: 'cat', y: 'value', legend: false };

/** The tick labels that start left of the chart's own box, where they are cut off. */
const cutOff = (container: Element) => {
	const svg = [...container.querySelectorAll('svg')].find((s) => s.querySelector('g.tick'))!;
	const { left } = svg.getBoundingClientRect();
	return [...svg.querySelectorAll('g.tick text')]
		.filter((text) => text.getBoundingClientRect().left < left - 0.5)
		.map((text) => text.textContent?.trim());
};
/** Long enough for the margins to settle: a label cut off now stays cut off. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 500));

describe('The room a y axis keeps for its tick labels', () => {
	// At these heights the first pass draws more ticks than the plot ends up with, once its margins settle.
	test.each([230, 250, 270])('holds the widest one, at a height of %i px', async (height) => {
		const { container } = await render(BarPlot, { ...props, height } as never);
		await waitForSvg(container);
		await settle();
		expect(cutOff(container)).toEqual([]);
	});

	test('gives the room back when the labels get narrower', async () => {
		/** Where the plot's first category is written: further right the wider the y margin. */
		const firstCategory = (container: Element) =>
			[...container.querySelectorAll('g.tick text')]
				.find((text) => text.textContent?.trim() === 'A')!
				.getBoundingClientRect().left - container.getBoundingClientRect().left;
		const { container, rerender } = await render(BarPlot, { ...props, height: 300 } as never);
		await waitForSvg(container);
		await settle();
		const narrow = firstCategory(container);

		await rerender({ data: ROWS.map((row) => ({ ...row, value: row.value * 1234567 })) } as never);
		await settle();
		expect(firstCategory(container)).toBeGreaterThan(narrow);

		await rerender({ data: ROWS } as never);
		await settle();
		await vi.waitFor(() => expect(Math.abs(firstCategory(container) - narrow)).toBeLessThan(1));
	});
});
