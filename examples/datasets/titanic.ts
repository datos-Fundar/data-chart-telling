// ── Titanic ─────────────────────────────────────────────────────────────────
// The 2,201 people aboard the Titanic, counted by class, sex, age group and
// whether they survived (the R `datasets::Titanic` table).

export type TitanicCount = {
	class: '1st' | '2nd' | '3rd' | 'Crew';
	sex: 'Female' | 'Male';
	age: 'Adult' | 'Child';
	survived: 'Yes' | 'No';
	count: number;
};

const CLASSES: TitanicCount['class'][] = ['1st', '2nd', '3rd', 'Crew'];

/** Counts by class, for each combination of survival, sex and age, as `[survived, sex, age, ...counts]`. */
const TABLE: [TitanicCount['survived'], TitanicCount['sex'], TitanicCount['age'], ...number[]][] = [
	['No', 'Male', 'Child', 0, 0, 35, 0],
	['No', 'Female', 'Child', 0, 0, 17, 0],
	['No', 'Male', 'Adult', 118, 154, 387, 670],
	['No', 'Female', 'Adult', 4, 13, 89, 3],
	['Yes', 'Male', 'Child', 5, 11, 13, 0],
	['Yes', 'Female', 'Child', 1, 13, 14, 0],
	['Yes', 'Male', 'Adult', 57, 14, 75, 192],
	['Yes', 'Female', 'Adult', 140, 80, 76, 20]
];

/** One row per class, sex, age group and outcome. */
export const TITANIC_COUNTS: TitanicCount[] = TABLE.flatMap(([survived, sex, age, ...counts]) =>
	CLASSES.map((cls, i) => ({ class: cls, sex, age, survived, count: counts[i] }))
);
