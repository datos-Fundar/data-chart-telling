// ── Income groups ───────────────────────────────────────────────────────────
// The World Bank's income classification of the 174 countries classified in 1990, 2000,
// 2010 and 2020 (World Bank, as distributed by Our World in Data, CC BY 4.0), as
// the number of countries that went through each path of groups.

export type IncomePath = {
	'1990': string;
	'2000': string;
	'2010': string;
	'2020': string;
	countries: number;
};

const PATHS: [string, string, string, string, number][] = [
	['High', 'High', 'High', 'High', 40],
	['Upper middle', 'High', 'High', 'High', 7],
	['Upper middle', 'Upper middle', 'High', 'High', 8],
	['Upper middle', 'Upper middle', 'Upper middle', 'High', 4],
	['Upper middle', 'Upper middle', 'Upper middle', 'Upper middle', 6],
	['Upper middle', 'Lower middle', 'Upper middle', 'Upper middle', 1],
	['Upper middle', 'Lower middle', 'Lower middle', 'Upper middle', 1],
	['Lower middle', 'Upper middle', 'High', 'High', 1],
	['Lower middle', 'Upper middle', 'Upper middle', 'High', 1],
	['Lower middle', 'Upper middle', 'Upper middle', 'Upper middle', 11],
	['Lower middle', 'Lower middle', 'Upper middle', 'Upper middle', 13],
	['Lower middle', 'Lower middle', 'Upper middle', 'Lower middle', 3],
	['Lower middle', 'Lower middle', 'Lower middle', 'Upper middle', 4],
	['Lower middle', 'Lower middle', 'Lower middle', 'Lower middle', 12],
	['Lower middle', 'Lower middle', 'Lower middle', 'Low', 1],
	['Lower middle', 'Low', 'Lower middle', 'Lower middle', 7],
	['Lower middle', 'Low', 'Lower middle', 'Low', 1],
	['Lower middle', 'Low', 'Low', 'Lower middle', 1],
	['Lower middle', 'Low', 'Low', 'Low', 1],
	['Low', 'Lower middle', 'High', 'Upper middle', 1],
	['Low', 'Lower middle', 'Upper middle', 'Upper middle', 2],
	['Low', 'Lower middle', 'Lower middle', 'Upper middle', 1],
	['Low', 'Lower middle', 'Lower middle', 'Lower middle', 3],
	['Low', 'Low', 'Lower middle', 'Lower middle', 13],
	['Low', 'Low', 'Lower middle', 'Low', 1],
	['Low', 'Low', 'Low', 'Lower middle', 9],
	['Low', 'Low', 'Low', 'Low', 21]
];

export const INCOME_PATHS: IncomePath[] = PATHS.map(([y1990, y2000, y2010, y2020, countries]) => ({
	'1990': y1990,
	'2000': y2000,
	'2010': y2010,
	'2020': y2020,
	countries
}));
