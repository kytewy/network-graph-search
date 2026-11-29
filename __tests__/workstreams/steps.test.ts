import { describe, expect, it } from 'vitest';
import { STEPS, dueLine, stepLine } from '@/lib/workstreams/steps';
import { createWorkstreamSchema } from '@/lib/contracts/workstreams';

describe('workstream steps', () => {
	it('has the five steps in order', () => {
		expect(STEPS.map((s) => s.label)).toEqual(['Brief', 'Collect', 'Analyze', 'Report', 'Monitor']);
		expect(stepLine('collect')).toBe('Collect · step 2 of 5');
	});

	it('moves on with the work, never back', async () => {
		const { laterStep, stepFromWork } = await import('@/lib/workstreams/steps');
		expect(stepFromWork({ documents: 0, answered: 0 })).toBe('brief');
		expect(stepFromWork({ documents: 3, answered: 0 })).toBe('collect');
		expect(stepFromWork({ documents: 3, answered: 1 })).toBe('analyze');
		expect(laterStep('report', 'analyze')).toBe('report');
		expect(laterStep('collect', 'analyze')).toBe('analyze');
	});
});

describe('dueLine', () => {
	const now = new Date(2026, 10, 26, 17, 0);
	it('says due, today or overdue', () => {
		expect(dueLine(new Date('2026-12-12'), now)).toBe('Due Dec 12');
		expect(dueLine(new Date('2026-11-26'), now)).toBe('Due today');
		expect(dueLine(new Date('2026-11-25'), now)).toBe('Overdue by 1 day');
		expect(dueLine(null, now)).toBeNull();
	});
});

describe('creating a workstream', () => {
	it('needs a name; goal and due date are optional', () => {
		expect(createWorkstreamSchema.safeParse({ name: '  ' }).success).toBe(false);
		expect(createWorkstreamSchema.parse({ name: ' EU vs Canada ', dueOn: '2026-12-12' })).toEqual({ name: 'EU vs Canada', dueOn: '2026-12-12' });
		expect(createWorkstreamSchema.safeParse({ name: 'x', dueOn: 'next week' }).success).toBe(false);
	});
});

describe('nameFromPurpose', () => {
	it('takes the first clause, without “so I can…”, about six words', async () => {
		const { nameFromPurpose } = await import('@/lib/workstreams/steps');
		expect(nameFromPurpose('Which AI rules bind our bank, and when, so I can brief the board')).toBe('Which AI rules bind our bank');
		expect(nameFromPurpose('what changes in 2027 so I can plan the budget')).toBe('What changes in 2027');
		expect(nameFromPurpose('')).toBe('');
	});
});
