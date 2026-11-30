import { NextRequest, NextResponse } from 'next/server';
import { fetchDocuments, searchPassages, searchPinecone } from '@/lib/services/vector_search';
import { groupPassages, rankDocuments } from '@/lib/search/passage-results';
import { documentDates } from '@/lib/search/document-dates';
import { buildPineconeFilter, logFilterExpression } from '@/lib/utils/pinecone-filters';
import { badRequest, rateLimit, serverError } from '@/lib/utils/api-guard';
import { parseSearchRequest, type SearchResponse } from '@/lib/contracts/search';
import { toApiEdges, toApiNode, type PineconeHit } from '@/lib/contracts/node';
import { searchWeb } from '@/lib/exa/search';
import { inScope, labelWebPages, scoreWebHits, webRequest } from '@/lib/search/web-results';

/** Web results added to a Both search (each costs an Exa result) */
const WEB_IN_BOTH = 10;

/** Most documents a search can be limited to (a workstream's shelf) */
const MAX_SHELF = 500;

export async function POST(request: NextRequest) {
	const limited = rateLimit(request, 'search');
	if (limited) return limited;

	try {
		// The body must be JSON; anything else is the caller's mistake, not ours
		let body: unknown;
		try {
			body = await request.json();
		} catch {
			return badRequest('Request body must be JSON');
		}

		const parsed = parseSearchRequest(body);
		if (!parsed.ok) return badRequest(parsed.error);
		const { query, topK: requestedTopK, filters = {} } = parsed.data;

		// Build Pinecone metadata filter expression from user filters
		const pineconeFilter = buildPineconeFilter(filters);
		logFilterExpression(filters, pineconeFilter);

		// "This workstream" / "This question": only these documents. Their passages carry the document's id,
		// so the search ranks the shelf's passages and the documents follow (document records have no id field)
		const raw0 = (filters as Record<string, unknown>).documents;
		const shelf = Array.isArray(raw0) ? raw0.filter((x): x is string => typeof x === 'string').slice(0, MAX_SHELF) : [];
		const onShelf = { document_id: { $in: shelf } };
		// Search in: the library (default), the web, or both
		const source = String((filters as { source?: unknown[] }).source?.[0] ?? 'library');
		const library = source !== 'web';
		const web = source === 'web' || source === 'both';
		// The Scope goes to the web too (dates exactly, the rest as hints), and is checked again after labelling
		const webWanted = source === 'web' ? requestedTopK : Math.min(WEB_IN_BOTH, requestedTopK);
		const asked = webRequest(query, webWanted, filters as Record<string, unknown>);
		const webSearch = web ? searchWeb(asked.query, asked.n, asked.options) : Promise.resolve([]);
		const passageFilter = shelf.length ? (pineconeFilter ? { $and: [pineconeFilter, onShelf] } : onShelf) : pineconeFilter;

		// Documents and their passages, searched together; a document can be found by either
		const [{ results }, passageHits] = await Promise.all([
			shelf.length || !library ? Promise.resolve({ results: { result: { hits: [] } } }) : searchPinecone(query, requestedTopK, true, pineconeFilter),
			library ? searchPassages(query, requestedTopK, passageFilter) : Promise.resolve([]),
		]);

		const raw = results as { result?: { hits?: PineconeHit[] }; matches?: PineconeHit[] };
		const docHits = raw?.result?.hits ?? raw?.matches ?? [];
		const groups = groupPassages(passageHits as PineconeHit[]);
		const ranked = rankDocuments(docHits, groups, requestedTopK);
		// Documents only a passage found aren't in the document hits yet: fetch their records
		const byId = new Map(docHits.map((h) => [h._id ?? h.id ?? '', h]));
		for (const hit of await fetchDocuments(ranked.map(([id]) => id).filter((id) => !byId.has(id)))) byId.set(hit._id, hit);
		const hits = ranked.filter(([id]) => byId.has(id)).map(([id, score]) => ({ ...byId.get(id)!, _score: score }));

		// Publication and added dates live in Postgres, for the timelines
		const dates = await documentDates(hits.map((h) => h._id ?? h.id ?? ''));

		const libraryNodes = hits.map((hit) => {
			const node = toApiNode(hit);
			const group = groups.get(node.id);
			return { ...node, ...(group && { passages: group.passages, matches: group.matches }), ...dates.get(node.id) };
		});
		// Web pages, scored like the library; a page already saved is left out (the library has it)
		const webPages = await scoreWebHits(query, await webSearch);
		const saved = await documentDates(webPages.map((n) => n.id));
		const labelled = await labelWebPages(webPages.filter((n) => !saved.has(n.id) && !libraryNodes.some((l) => l.id === n.id)));
		const fresh = labelled.filter((n) => inScope(n, filters as Record<string, unknown>)).slice(0, webWanted);
		const reply: SearchResponse = {
			nodes: [...libraryNodes, ...fresh].sort((a, b) => b.score - a.score),
			edges: toApiEdges(hits),
		};
		return NextResponse.json(reply);
	} catch (error) {
		return serverError('reranked-vector-search', error, 'Search failed');
	}
}
