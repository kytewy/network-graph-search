/** "Find sources": asks Exa's agent for sources that help answer one workstream question. Server only. */
import { z } from 'zod';
import { parseJSONObject } from '@/lib/utils/openai-client';
import { EXA_MODEL, exa } from './client';

export const MAX_FOUND = 15;
/** Quick is cheap and takes about a minute; Deep reads further */
export const EFFORT = { quick: 'low', deep: 'high' } as const;
export type Effort = keyof typeof EFFORT;

export type FoundSource = { title: string; url: string; publisher: string | null; published: string | null; why: string };

const text = { type: 'string' } as const;
const maybe = { type: ['string', 'null'] } as const;
/** The shape the agent must answer in */
export const SOURCES_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['sources'],
	properties: {
		sources: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'url', 'publisher', 'published', 'why'],
				properties: { title: text, url: text, publisher: maybe, published: { ...maybe, description: 'YYYY-MM-DD if the page states it' }, why: { ...text, description: 'One sentence: how it helps answer the question' } },
			},
		},
	},
};

export function findSourcesInput(topic: string, question: string): string {
	return [
		`Research topic: ${topic}`,
		`Question: ${question}`,
		`Find up to ${MAX_FOUND} web pages that help answer this question. Prefer primary sources: laws, regulators, government guidance, official reports; then reputable analysis (law firms, research institutes, major news).`,
		'Give each page’s own URL (not a search page or a PDF viewer), its title, the publishing organisation, the date it states, and one sentence on how it helps.',
	].join('\n');
}

const item = z.object({ title: z.string().trim().min(1).max(300), url: z.string().trim().max(2000), publisher: z.string().trim().max(120).nullish(), published: z.string().nullish(), why: z.string().trim().max(400).nullish() });

/** The agent's reply as clean sources: real http(s) links, each once, dates only when they look like dates */
export function parseSources(reply: string | null | undefined): FoundSource[] {
	const raw = parseJSONObject(reply).sources;
	const seen = new Set<string>();
	const out: FoundSource[] = [];
	for (const entry of Array.isArray(raw) ? raw : []) {
		const p = item.safeParse(entry);
		if (!p.success) continue;
		let url: URL;
		try { url = new URL(p.data.url); } catch { continue; }
		if (!/^https?:$/.test(url.protocol)) continue;
		url.hash = '';
		const key = url.toString().replace(/\/$/, '').toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		const date = p.data.published?.match(/^\d{4}-\d{2}(-\d{2})?/)?.[0] ?? null;
		out.push({ title: p.data.title, url: url.toString(), publisher: p.data.publisher || null, published: date, why: p.data.why ?? '' });
		if (out.length === MAX_FOUND) break;
	}
	return out;
}

/** Runs the agent (streamed, so Deep is allowed and Stop works); onStep fires as it works */
export async function findSources(topic: string, question: string, effort: Effort, signal: AbortSignal, onStep: () => void): Promise<FoundSource[]> {
	const stream = await exa().responses.create(
		{
			model: EXA_MODEL,
			input: findSourcesInput(topic, question),
			// Exa takes efforts the SDK's type doesn't list yet
			reasoning: { effort: EFFORT[effort] as 'low' | 'high' },
			stream: true,
			text: { format: { type: 'json_schema', name: 'found_sources', schema: SOURCES_SCHEMA, strict: true } },
		},
		{ signal }
	);
	for await (const event of stream) {
		if (event.type === 'response.completed') return parseSources(event.response.output_text);
		if (event.type === 'response.failed' || event.type === 'error') throw new Error('Exa couldn’t finish the search');
		if (event.type.startsWith('response.output_item') || event.type.includes('search')) onStep();
	}
	throw new Error('Exa stopped before finishing');
}
