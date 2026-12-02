/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { sessionFor, toCreate, readSeeds } from '../../scripts/seed-workstreams.mjs';
import { questionsOf } from '@/lib/workstreams/questions';
import { nameFromPurpose } from '@/lib/workstreams/steps';
import { briefSchema, BRIEF_LIMITS } from '@/lib/workstreams/brief';

describe('seed workstreams', () => {
	it('builds a session whose questions the app reads back, in order, the first one open', () => {
		const qs = ['Which features are high-risk?', 'When do the rules apply?'];
		const session = sessionFor(qs);
		expect(questionsOf(session).map((q) => q.text)).toEqual(qs);
		expect(session.chats.map((c: { name: string }) => c.name)).toEqual(qs.map(nameFromPurpose));
		expect(session.activeChatId).toBe(session.chats[0].id);
		expect(new Set(session.chats.map((c: { id: string }) => c.id)).size).toBe(2);
	});

	it('only creates seeds whose name is not already taken, so running it twice adds nothing', () => {
		const seeds = [{ name: 'EU AI Act readiness' }, { name: 'Other' }];
		expect(toCreate(seeds, ['eu ai act readiness ']).map((s) => s.name)).toEqual(['Other']);
		expect(toCreate(seeds, [])).toHaveLength(2);
	});

	it('the seed file is valid: a name, questions, and a Brief the app accepts', () => {
		const seeds = readSeeds(readFileSync('db/seeds/workstreams.json', 'utf8'));
		expect(seeds.length).toBeGreaterThan(0);
		for (const s of seeds) {
			expect(s.name.trim()).not.toBe('');
			expect(s.questions.length).toBeGreaterThan(0);
			expect(briefSchema.safeParse({ aim: s.aim, reader: s.reader, useCase: s.useCase, scope: s.scope }).success).toBe(true);
			expect(s.reader, `${s.name} says who reads it`).toBeTruthy();
			expect((s.aim ?? '').length).toBeLessThanOrEqual(BRIEF_LIMITS.aim);
		}
	});

	it('rejects a seed file without names or questions', () => {
		expect(() => readSeeds('[{"name": "", "questions": ["q"]}]')).toThrow();
		expect(() => readSeeds('[{"name": "A", "questions": []}]')).toThrow();
		expect(() => readSeeds('{}')).toThrow();
	});
});
