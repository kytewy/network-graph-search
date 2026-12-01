#!/usr/bin/env node
/**
 * Replaces the AI Act's articles with the official text, and adds its annexes.
 *
 *   node scripts/import-ai-act.mjs            # dry run: what would change
 *   node scripts/import-ai-act.mjs --apply    # writes Postgres and the search copies
 *   node scripts/index-passages.mjs 'A%'      # then re-indexes the articles' and annexes' passages
 *
 * The first scrape left some articles empty, cut, or holding a website's AI summary in place of the
 * law. This reads the Official Journal text (Regulation (EU) 2024/1689) from the Publications Office.
 * Articles keep their ids, titles and search embeddings (title + summary); only their text changes.
 * Pass a saved copy of the page as an .html argument to work offline.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const SOURCE = 'http://publications.europa.eu/resource/celex/32024R1689';
const ELI = 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj';
const PUBLISHED = '2024-07-12';
/** Same cut as saved links (lib/sources/save-link.ts SEARCH_COPY) */
const CUT = { chunkChars: 10_000, contentChars: 15_000, summaryChars: 2_000 };
const ROMAN = { I: 1, V: 5, X: 10, L: 50 };

const roman = (s) => [...s].reduce((n, c, i) => (ROMAN[c] < (ROMAN[s[i + 1]] ?? 0) ? n - ROMAN[c] : n + ROMAN[c]), 0);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) =>
	s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
		e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m));
const plain = (html) => decode(html.replace(/<[^>]+>/g, '')).replace(/[\s ]+/g, ' ').trim();
const titles = (html, cls) => [...html.matchAll(new RegExp(`<p[^>]*class="${cls}"[^>]*>([\\s\\S]*?)</p>`, 'g'))].map((m) => plain(m[1]));

/** Where the next article, annex, chapter or section, or the end matter, begins */
const NEXT = /id="(?:art_\d+|anx_[IVXL]+|cpt_[IVXL]+(?:\.sct_\d+)?)"|class="oj-final"|class="oj-doc-sep"/g;

/** One article's or annex's text: one paragraph or point per line, each point's letter in front */
function bodyText(block) {
	const html = block
		.replace(/\s+/g, ' ') // the source's line breaks are only layout
		.replace(/<a [^>]*href="#ntr[^"]*"[^>]*>[\s\S]*?<\/a>/g, '') // footnote markers
		.replace(/<p[^>]*class="oj-(?:note|ti-art|sti-art|doc-ti)"[^>]*>[\s\S]*?<\/p>/g, '') // footnotes and titles
		.replace(/<\/p>\s*<\/td>\s*<td[^>]*>/g, ' ') // "(a)" and its point on one line
		.replace(/(<p[^>]*display: ?inline[^>]*>[^<]*)<\/p>/g, '$1') // the same, laid out inline
		.replace(/<\/(?:p|tr|div|table)>|<br\s*\/?>/g, '\n');
	return html.split('\n').map(plain).filter(Boolean).join('\n');
}

/** @returns {{ id: string, kind: 'article' | 'annex', title: string, url: string, body: string }[]} */
export function parseAiAct(html) {
	const docs = [];
	for (const m of html.matchAll(/id="(art_(\d+)|anx_([IVXL]+))"/g)) {
		const start = html.indexOf('>', m.index) + 1;
		NEXT.lastIndex = start;
		const next = NEXT.exec(html);
		const block = html.slice(start, next ? html.lastIndexOf('<', next.index) : html.length);
		if (m[2]) {
			docs.push({ id: `A${m[2]}`, kind: 'article', title: `Article ${m[2]}: ${titles(block, 'oj-sti-art')[0] ?? ''}`.trim(), url: `${ELI}#${m[1]}`, body: bodyText(block) });
		} else {
			const [, subtitle] = titles(block, 'oj-doc-ti');
			docs.push({ id: `ANX${roman(m[3])}`, kind: 'annex', title: `Annex ${m[3]}${subtitle ? `: ${subtitle}` : ''}`, url: `${ELI}#${m[1]}`, body: bodyText(block) });
		}
	}
	return docs;
}

/** A new annex's search record, shaped like the articles' records */
export function newSearchRecord(doc) {
	const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}... [Content truncated]` : s);
	return {
		_id: doc.id,
		label: doc.title,
		chunk_text: `${doc.title}. ${doc.body}`.slice(0, CUT.chunkChars),
		content: cut(doc.body, CUT.contentChars),
		summary: doc.body.split('\n')[0].slice(0, CUT.summaryChars),
		publisher: 'Government',
		documentType: 'Law',
		country: 'European Union',
		continent: 'Europe',
		url: doc.url,
		published_month: Number(PUBLISHED.slice(0, 4) + PUBLISHED.slice(5, 7)),
	};
}

async function main() {
	try {
		process.loadEnvFile?.();
	} catch {}
	const apply = process.argv.includes('--apply');
	const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
	const html = file
		? await readFile(file, 'utf8')
		: await fetch(SOURCE, { headers: { Accept: 'application/xhtml+xml', 'Accept-Language': 'eng' } }).then((r) => {
				if (!r.ok) throw new Error(`Couldn't fetch the AI Act (${r.status})`);
				return r.text();
			});
	const docs = parseAiAct(html);
	const count = (kind) => docs.filter((d) => d.kind === kind && d.body).length;
	if (count('article') !== 113 || count('annex') !== 13) throw new Error(`Expected 113 articles and 13 annexes with text, found ${count('article')} and ${count('annex')}`);

	const { DATABASE_URL, PINECONE_API_KEY, PINECONE_INDEX_NAME, PINECONE_INDEX_HOST, PINECONE_NAMESPACE } = process.env;
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set (see .env.example)');
	const { default: postgres } = await import('postgres');
	const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
	try {
		const old = new Map((await sql`SELECT id, length(coalesce(body, '')) AS chars FROM documents WHERE id = ANY(${docs.map((d) => d.id)})`).map((r) => [r.id, r.chars]));
		for (const d of docs) console.log(`${d.id.padEnd(5)} ${String(old.get(d.id) ?? 'new').padStart(6)} → ${String(d.body.length).padStart(6)}  ${d.title.slice(0, 70)}`);
		if (!apply) return console.log('\nDry run. Add --apply to write.');
		if (!PINECONE_API_KEY || !PINECONE_INDEX_NAME) throw new Error('PINECONE_API_KEY and PINECONE_INDEX_NAME must be set');
		const { Pinecone } = await import('@pinecone-database/pinecone');
		const ns = new Pinecone({ apiKey: PINECONE_API_KEY }).index(PINECONE_INDEX_NAME, PINECONE_INDEX_HOST || undefined).namespace(PINECONE_NAMESPACE || 'example-namespace');
		for (const d of docs) {
			if (d.kind === 'article') {
				await sql`UPDATE documents SET body = ${d.body} WHERE id = ${d.id}`;
				await ns.update({ id: d.id, metadata: { content: newSearchRecord(d).content } });
			} else {
				const r = newSearchRecord(d);
				await sql`
					INSERT INTO documents (id, title, url, source, publisher, document_type, country, continent, summary, body, published_at)
					VALUES (${d.id}, ${d.title}, ${d.url}, 'index', ${r.publisher}, ${r.documentType}, ${r.country}, ${r.continent}, ${r.summary}, ${d.body}, ${PUBLISHED})
					ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, url = EXCLUDED.url, summary = EXCLUDED.summary, body = EXCLUDED.body`;
				await ns.upsertRecords([r]);
			}
		}
		console.log(`\nWrote ${docs.length} documents. Now re-index their passages:  node scripts/index-passages.mjs 'A%'`);
	} finally {
		await sql.end();
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
