/**
 * @vitest-environment node
 */
import { parseAiAct, newSearchRecord } from '../../scripts/import-ai-act.mjs';
import { splitPassages } from '@/lib/passages/passages.mjs';

// The shape of the official text (EUR-Lex / Publications Office XHTML), cut down
const point = (marker: string, text: string) =>
	`<table><col/><tbody><tr><td valign="top"><p class="oj-normal">${marker}</p></td><td valign="top"><p class="oj-normal">${text}</p></td></tr></tbody></table>`;
const HTML = `
<div class="eli-subdivision" id="cpt_III"><p class="oj-ti-section-1">CHAPTER III</p>
<div class="eli-subdivision" id="art_16">
	<p class="oj-ti-art">Article 16</p>
	<div class="eli-title" id="art_16.tit_1"><p class="oj-sti-art">Obligations of providers of high-risk AI systems</p></div>
	<p class="oj-normal">Providers of high-risk AI systems shall:</p>
	${point('(a)', 'ensure that their high-risk AI systems are compliant with the requirements set out in Section 2;')}
	${point('(b)', 'indicate their name &amp; address, as set out in Regulation (EU) 2019/1020<a id="ntc1-X" href="#ntr1-X"> (<span class="oj-super oj-note-tag">1</span>)</a>;')}
	<p class="oj-note"><a id="ntr1-X" href="#ntc1-X">(<span class="oj-super">1</span>)</a> Regulation (EU) 2019/1020 of 20 June 2019.</p>
</div>
<div class="eli-subdivision" id="art_17">
	<p class="oj-ti-art">Article 17</p>
	<div class="eli-title"><p class="oj-sti-art">Quality management system</p></div>
	<div id="017.001"><p class="oj-normal">1.   Providers of high-risk AI systems shall put a quality management system in place.</p></div>
	<div id="017.002"><p class="oj-normal">2.   The implementation shall be proportionate to the size of the provider’s organisation.</p></div>
</div></div>
<p class="oj-final">Done at Brussels, 13 June 2024.</p>
<hr class="oj-doc-sep"/>
<div class="eli-container" id="anx_III">
	<p class="oj-doc-ti">ANNEX III</p>
	<p class="oj-doc-ti">High-risk AI systems referred to in Article 6(2)</p>
	<p class="oj-normal">High-risk AI systems pursuant to Article 6(2) are the AI systems listed in any of the following areas:</p>
	<table><tbody><tr><td><p class="oj-normal">1.</p></td><td><p class="oj-normal">Biometrics, in so far as their use is permitted:</p>
		${point('(a)', 'remote biometric identification systems.')}
	</td></tr></tbody></table>
</div>
<hr class="oj-doc-sep"/>
<div class="eli-container" id="anx_IV"><p class="oj-doc-ti">ANNEX IV</p><p class="oj-doc-ti">Technical documentation referred to in Article 11(1)</p>
	<p class="oj-normal">The technical documentation shall contain at least the following information.</p></div>`;

describe('importing the AI Act from its official text', () => {
	const docs = parseAiAct(HTML);
	const byId = Object.fromEntries(docs.map((d) => [d.id, d]));

	it('finds every article and annex, with ids the library already uses (A16) or new ones (ANX3)', () => {
		expect(docs.map((d) => d.id)).toEqual(['A16', 'A17', 'ANX3', 'ANX4']);
		expect(byId.ANX3.title).toBe('Annex III: High-risk AI systems referred to in Article 6(2)');
		expect(byId.A16.title).toBe('Article 16: Obligations of providers of high-risk AI systems');
	});

	it('keeps the law’s own words, one point per line, with each point’s letter in front', () => {
		expect(byId.A16.body).toBe(
			'Providers of high-risk AI systems shall:\n' +
				'(a) ensure that their high-risk AI systems are compliant with the requirements set out in Section 2;\n' +
				'(b) indicate their name & address, as set out in Regulation (EU) 2019/1020;'
		);
		expect(byId.ANX3.body).toContain('1. Biometrics, in so far as their use is permitted:\n(a) remote biometric identification systems.');
	});

	it('leaves out the headings, footnotes, signatures and whatever comes after the article', () => {
		expect(byId.A17.body).toBe(
			'1. Providers of high-risk AI systems shall put a quality management system in place.\n' +
				'2. The implementation shall be proportionate to the size of the provider’s organisation.'
		);
		expect(byId.A16.body).not.toMatch(/Article 16|20 June 2019|\(1\)/);
		expect(docs.some((d) => /Done at|ANNEX|Article 17$/m.test(d.body))).toBe(false);
	});

	it('splits into passages without mistaking a point for a heading', () => {
		const passages = splitPassages(byId.A16.body);
		expect(passages).toHaveLength(1);
		expect(passages[0].heading).toBeNull();
	});

	it('gives a new annex a search record shaped like the articles’ records', () => {
		expect(newSearchRecord(byId.ANX3)).toEqual({
			_id: 'ANX3',
			label: byId.ANX3.title,
			chunk_text: `${byId.ANX3.title}. ${byId.ANX3.body}`,
			content: byId.ANX3.body,
			summary: 'High-risk AI systems pursuant to Article 6(2) are the AI systems listed in any of the following areas:',
			publisher: 'Government',
			documentType: 'Law',
			country: 'European Union',
			continent: 'Europe',
			url: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj#anx_III',
			published_month: 202407,
		});
	});

	it('cuts a long text in the search copy, as saved links do', () => {
		const long = { ...byId.ANX4, body: 'x'.repeat(20_000) };
		expect(newSearchRecord(long).content).toMatch(/^x{15000}\.\.\. \[Content truncated\]$/);
		expect(newSearchRecord(long).chunk_text.length).toBe(10_000);
	});
});
