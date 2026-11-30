import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const setArchived = vi.fn();
const deleteWorkstream = vi.fn();
const updateWorkstream = vi.fn();
const listWorkstreams = vi.fn();
vi.mock('@/lib/workstreams/store', () => ({
	setArchived: (...a: unknown[]) => setArchived(...a),
	deleteWorkstream: (...a: unknown[]) => deleteWorkstream(...a),
	updateWorkstream: (...a: unknown[]) => updateWorkstream(...a),
	listWorkstreams: () => listWorkstreams(),
	createWorkstream: vi.fn(),
}));

import { DELETE, PATCH } from '@/app/api/workstreams/[id]/route';
import { GET } from '@/app/api/workstreams/route';
import { resetRateLimits } from '@/lib/utils/api-guard';

const ID = '00000000-0000-4000-8000-000000000001';
const ctx = { params: Promise.resolve({ id: ID }) };
const req = (method: string, body?: unknown) => new NextRequest(`http://localhost/api/workstreams/${ID}`, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });

beforeEach(() => {
	resetRateLimits();
	[setArchived, deleteWorkstream, updateWorkstream, listWorkstreams].forEach((f) => f.mockReset());
});

describe('archiving and deleting a workstream', () => {
	it('archives and restores with { archived }', async () => {
		setArchived.mockResolvedValue(true);
		expect((await PATCH(req('PATCH', { archived: true }), ctx)).status).toBe(200);
		expect(setArchived).toHaveBeenCalledWith(ID, true);
		await PATCH(req('PATCH', { archived: false }), ctx);
		expect(setArchived).toHaveBeenLastCalledWith(ID, false);
		expect(updateWorkstream).not.toHaveBeenCalled();
	});

	it('still edits the name and questions as before', async () => {
		updateWorkstream.mockResolvedValue(true);
		expect((await PATCH(req('PATCH', { name: 'Renamed' }), ctx)).status).toBe(200);
		expect(setArchived).not.toHaveBeenCalled();
	});

	it('deletes, and says when there is no such workstream', async () => {
		deleteWorkstream.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		expect((await DELETE(req('DELETE'), ctx)).status).toBe(200);
		expect((await DELETE(req('DELETE'), ctx)).status).toBe(404);
	});

	it('leaves archived ones out of the switcher list', async () => {
		listWorkstreams.mockResolvedValue([{ id: 'a', name: 'Live', archivedAt: null }, { id: 'b', name: 'Old', archivedAt: new Date() }]);
		const list = await (await GET()).json();
		expect(list.map((w: { name: string }) => w.name)).toEqual(['Live']);
	});
});
