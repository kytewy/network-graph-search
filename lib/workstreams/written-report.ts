/** The workstream's written report (R4): written from its Report answers, checked, saved. Server only. */
import type { ReportEdits } from '@/lib/contracts/workstreams';
import { db } from '@/lib/db/client';
import { getAnswerCompletion, REPORT_MAX_TOKENS, reportModel } from '@/lib/utils/openai-client';
import { AnswerError, questionAnswers } from './answers';
import { topicLine } from './brief';
import { questionsOf } from './questions';
import { applyMemoEdit, cleanMemo, isMemo, memoPrompt, type Memo } from './memo-writing';
import { applyReportEdits, cleanReport, gatherReport, reportPrompt, type WrittenReport } from './report-writing';
import { getSession } from './store';

export type SavedReport = { report: WrittenReport; model: string; writtenAt: Date };

export async function getWrittenReport(id: string): Promise<SavedReport | null> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const [row] = await db()<SavedReport[]>`SELECT report, model, written_at AS "writtenAt" FROM written_reports WHERE workstream_id = ${id}`;
	return row ?? null;
}

/** Writes (or rewrites) the report from the questions' written answers; claims borrow their points' checked quotes */
export async function writeReport(id: string): Promise<SavedReport> {
	const ws = await getSession(id);
	if (!ws) throw new AnswerError('No such workstream');
	const { inputs, cites } = gatherReport(questionsOf(ws.session, ws.goal), [...(await questionAnswers(id)).values()]);
	if (!inputs.length) throw new AnswerError('Write at least one question’s answer first');
	const model = reportModel();
	const report = cleanReport(await getAnswerCompletion(reportPrompt(topicLine(ws.name, ws), inputs), model, REPORT_MAX_TOKENS), cites);
	if (!report) throw new Error('The AI didn’t return a report');
	const sql = db();
	const [row] = await sql<SavedReport[]>`
		INSERT INTO written_reports (workstream_id, report, model, written_at) VALUES (${id}, ${sql.json(report as never)}, ${model}, now())
		ON CONFLICT (workstream_id) DO UPDATE SET report = EXCLUDED.report, model = EXCLUDED.model, written_at = now()
		RETURNING report, model, written_at AS "writtenAt"`;
	return row;
}

/** Saves the researcher's edits over the saved report; null when no report has been written yet */
export async function saveReportEdits(id: string, edits: ReportEdits): Promise<SavedReport | null> {
	const saved = await getWrittenReport(id);
	if (!saved) return null;
	const sql = db();
	const [row] = await sql<SavedReport[]>`
		UPDATE written_reports SET report = ${sql.json(applyReportEdits(saved.report, edits) as never)} WHERE workstream_id = ${id}
		RETURNING report, model, written_at AS "writtenAt"`;
	return row ?? null;
}

export type SavedMemo = { report: Memo; model: string; writtenAt: Date };

/** The saved memo, or null before one is written (an older structured report counts as none) */
export async function getMemo(id: string): Promise<SavedMemo | null> {
	const saved = (await getWrittenReport(id)) as unknown as SavedMemo | null;
	return saved && isMemo(saved.report) ? saved : null;
}

/** Writes (or rewrites) the memo from the questions' written answers; claims borrow their points' checked quotes */
export async function writeMemo(id: string): Promise<SavedMemo> {
	const ws = await getSession(id);
	if (!ws) throw new AnswerError('No such workstream');
	const { inputs, cites } = gatherReport(questionsOf(ws.session, ws.goal), [...(await questionAnswers(id)).values()]);
	if (!inputs.length) throw new AnswerError('Write at least one question’s answer first');
	const model = reportModel();
	const memo = cleanMemo(await getAnswerCompletion(memoPrompt(topicLine(ws.name, ws), inputs), model, REPORT_MAX_TOKENS), cites);
	if (!memo) throw new Error('The AI didn’t return a memo');
	return saveRow(id, memo, model);
}

/** Saves the researcher's edit over the memo; null when no memo has been written yet */
export async function saveMemoEdit(id: string, markdown: string): Promise<SavedMemo | null> {
	const saved = await getMemo(id);
	return saved && saveRow(id, applyMemoEdit(saved.report, markdown), saved.model, false);
}

async function saveRow(id: string, memo: Memo, model: string, rewritten = true): Promise<SavedMemo> {
	const sql = db();
	const [row] = await sql<SavedMemo[]>`
		INSERT INTO written_reports (workstream_id, report, model, written_at) VALUES (${id}, ${sql.json(memo as never)}, ${model}, now())
		ON CONFLICT (workstream_id) DO UPDATE SET report = EXCLUDED.report, model = EXCLUDED.model,
			written_at = CASE WHEN ${rewritten} THEN now() ELSE written_reports.written_at END
		RETURNING report, model, written_at AS "writtenAt"`;
	return row;
}
