#!/usr/bin/env node
/**
 * Adds the demo workstreams in db/seeds/workstreams.json (Brief and questions; no answers, so every
 * answer testers see is written live from real sources). A workstream whose name is taken is skipped,
 * so running it again adds nothing.
 *
 *   docker compose exec app node scripts/seed-workstreams.mjs      (local)
 *   node scripts/seed-workstreams.mjs                              (Render Shell: DATABASE_URL is set)
 *
 * The session mirrors emptySession() in lib/workstreams/questions.ts; __tests__/db/seed.test.ts checks
 * that the app reads it back.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';

const SEEDS = new URL('../db/seeds/workstreams.json', import.meta.url);

/** Same as nameFromPurpose() in lib/workstreams/steps.ts: the first clause, at most six words */
function nameFromPurpose(purpose) {
	const first = purpose.trim().split(/,|\bso (?:that )?(?:I|we) can\b|[.?!;:\n]/i)[0]?.trim() ?? '';
	const words = first.split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
	return words ? words[0].toUpperCase() + words.slice(1) : '';
}

/** A fresh session holding just the questions, each one a chat, the first one open */
export function sessionFor(questions) {
	const now = Date.now();
	const chats = questions.map((q) => q.trim()).filter(Boolean).map((text, i) => ({
		id: `chat-seed-${now.toString(36)}-${i}`,
		name: nameFromPurpose(text) || 'Question',
		goal: text,
		createdAt: now + i,
	}));
	return { v: 1, goal: '', rounds: [], results: [], links: [], selectedSearches: [], context: [], chat: [], chats, ...(chats[0] && { activeChatId: chats[0].id }) };
}

const key = (name) => name.trim().toLowerCase();

/**
 * The seeds whose names aren't taken yet
 * @template {{ name: string }} T
 * @param {T[]} seeds
 * @param {string[]} existingNames
 * @returns {T[]}
 */
export function toCreate(seeds, existingNames) {
	const taken = new Set(existingNames.map(key));
	return seeds.filter((s) => !taken.has(key(s.name)));
}

/** The seed file, checked: every seed has a name and at least one question */
export function readSeeds(json) {
	const seeds = JSON.parse(json);
	if (!Array.isArray(seeds)) throw new Error('The seed file must be a list of workstreams');
	for (const s of seeds) {
		if (typeof s.name !== 'string' || !s.name.trim()) throw new Error('Every seed needs a name');
		if (!Array.isArray(s.questions) || !s.questions.some((q) => typeof q === 'string' && q.trim())) throw new Error(`"${s.name}" needs at least one question`);
	}
	return seeds;
}

async function main() {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL is not set');
	const sql = postgres(url, { max: 1, onnotice: () => {} });
	try {
		const seeds = readSeeds(await readFile(SEEDS, 'utf8'));
		const existing = (await sql`SELECT name FROM workstreams`).map((r) => r.name);
		const todo = toCreate(seeds, existing);
		for (const s of todo) {
			await sql`
				INSERT INTO workstreams (name, aim, reader, use_case, scope, session, step)
				VALUES (${s.name.trim()}, ${s.aim ?? null}, ${s.reader ?? null}, ${s.useCase ?? null}, ${sql.json(s.scope ?? { continents: [], published: [] })},
					${sql.json(sessionFor(s.questions))}, 'collect')`;
			console.log(`added "${s.name}"`);
		}
		for (const s of seeds.filter((s) => !todo.includes(s))) console.log(`skipped "${s.name}" (already there)`);
	} finally {
		await sql.end();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
