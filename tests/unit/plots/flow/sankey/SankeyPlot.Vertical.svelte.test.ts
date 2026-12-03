import { render } from 'vitest-browser-svelte';
import { describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import SankeyPlot from '$lib/plots/flow/sankey/Plot.svelte';
import { PENGUIN_COUNTS_BY_SEX } from '$datasets';
import { DEFAULT_CONFIG } from '$lib/configuration/config.svelte';
import { waitForSvg } from '../../_helpers/svg';

const VERTICAL = {
	width: 600,
	height: 600,
	data: PENGUIN_COUNTS_BY_SEX,
	columns: ['species', 'island', 'sex'] as string[],
	value: 'count',
	styles: { orientation: 'vertical' as const }
};

const ribbons = (svg: SVGElement) =>
	Array.from(svg.querySelectorAll<SVGPathElement>('g.ribbon path')).filter(
		(path) => path.getAttribute('fill') !== 'transparent'
	);

/** The center of the text that starts with `name`, in px of the page. */
const centerOf = (svg: SVGElement, name: string) => {
	const text = Array.from(svg.querySelectorAll('text')).find((el) =>
		el.textContent?.startsWith(name)
	)!;
	const box = text.getBoundingClientRect();
	return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

describe('SankeyPlot - vertical', () => {
	test('stacks the columns from the top down, each name to the left of its row', async () => {
		const { container } = await render(SankeyPlot, { props: VERTICAL });
		const svg = await waitForSvg(container);
		await expect.poll(() => container.textContent).toContain('Torgersen 47');
		const [species, island, sex] = ['species', 'island', 'sex'].map((name) => centerOf(svg, name));
		expect(species.y).toBeLessThan(island.y);
		expect(island.y).toBeLessThan(sex.y);
		const frame = svg.getBoundingClientRect();
		const gentoo = centerOf(svg, 'Gentoo 119');
		expect(species.x).toBeLessThan(gentoo.x);
		expect(species.x).toBeLessThan(frame.left + frame.width / 2);
	});

	test('draws a ribbon per link, flowing down between the rows', async () => {
		const { container } = await render(SankeyPlot, { props: VERTICAL });
		const svg = await waitForSvg(container);
		await expect.poll(() => ribbons(svg).length).toBe(11);
		const rows = (['species', 'island', 'sex'] as const).map((name) => centerOf(svg, name).y);
		for (const ribbon of ribbons(svg)) {
			const { top, bottom } = ribbon.getBoundingClientRect();
			// Each link spans the gap between two neighbouring rows, and no more.
			const gap = rows.slice(1).findIndex((row, i) => top < rows[i] + 20 && bottom > row - 20);
			expect(gap).toBeGreaterThanOrEqual(0);
			expect(bottom - top).toBeGreaterThan(Math.abs(rows[1] - rows[0]) * 0.8);
		}
	});

	test('draws the nodes as bars that lie across the plot, as long as their value', async () => {
		const { container } = await render(SankeyPlot, { props: VERTICAL });
		const svg = await waitForSvg(container);
		await expect.poll(() => container.textContent).toContain('Gentoo 119');
		const bars = Array.from(svg.querySelectorAll('rect')).filter(
			(rect) => rect.getAttribute('fill') !== 'transparent' && rect.style.fill !== 'transparent'
		);
		const lying = bars.filter((rect) => {
			const { width, height } = rect.getBoundingClientRect();
			return height > 0 && height < 20 && width > height;
		});
		expect(lying.length).toBeGreaterThanOrEqual(8);
	});

	test('a node lights up every link it is an end of', async () => {
		const { container } = await render(SankeyPlot, {
			props: { ...VERTICAL, tooltip: true, markers: [{ type: 'hover' }] }
		});
		const svg = await waitForSvg(container);
		const nodes = () =>
			Array.from(svg.querySelectorAll<SVGElement>('rect')).filter(
				(rect) =>
					(rect.style.fill === 'transparent' || rect.getAttribute('fill') === 'transparent') &&
					rect.getBoundingClientRect().height < 20
			);
		await expect.poll(() => nodes().length).toBe(8);
		await expect.poll(() => ribbons(svg).length).toBe(11);
		// Settled: the label has stopped moving.
		let last = '';
		await expect
			.poll(() => {
				const now = JSON.stringify(centerOf(svg, 'Biscoe 163'));
				const same = now === last;
				last = now;
				return same;
			})
			.toBe(true);
		const lit = () =>
			ribbons(svg).filter(
				(path) =>
					Number(path.getAttribute('fill-opacity')) ===
					DEFAULT_CONFIG.sankey.links.activeFillOpacity
			).length;
		expect(lit()).toBe(0);
		// The node whose bar the label sits under.
		const label = centerOf(svg, 'Biscoe 163');
		const distance = (rect: SVGElement) => {
			const box = rect.getBoundingClientRect();
			return Math.hypot(box.left + box.width / 2 - label.x, box.top + box.height / 2 - label.y);
		};
		const biscoe = nodes().sort((a, b) => distance(a) - distance(b))[0];
		await userEvent.hover(page.elementLocator(biscoe), { force: true });
		await expect
			.poll(() => container.querySelector('.dct-tooltip')?.textContent)
			.toContain('Biscoe');
		// Gentoo and Adelie reach it; its females and males leave it.
		await expect.poll(lit).toBe(4);
	});

	test('keeps its rows in every panel of a facet', async () => {
		const { container } = await render(SankeyPlot, {
			props: {
				width: 900,
				height: 500,
				data: PENGUIN_COUNTS_BY_SEX,
				columns: ['species', 'island'],
				value: 'count',
				facet: { by: 'sex' },
				styles: { orientation: 'vertical' as const }
			}
		});
		await waitForSvg(container);
		const drawn = () =>
			Array.from(container.querySelectorAll<SVGPathElement>('g.ribbon path')).filter(
				(path) => path.getAttribute('fill') !== 'transparent'
			);
		// 5 species-island links with penguins in each of the two panels.
		await expect.poll(() => drawn().length).toBe(10);
		for (const ribbon of drawn()) {
			const { width, height } = ribbon.getBoundingClientRect();
			expect(height).toBeGreaterThan(0);
			expect(width).toBeGreaterThan(0);
		}
	});
});
