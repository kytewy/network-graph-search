import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BriefEditor } from '@/components/workstreams/BriefEditor';

const fetchMock = vi.fn(async () => new Response('{"ok":true}'));
const sent = () => fetchMock.mock.calls.map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)));
const blank = { aim: null, reader: null, useCase: null, scope: null };
const pill = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
	fetchMock.mockClear();
	vi.stubGlobal('fetch', fetchMock);
});

describe('the Brief’s reader', () => {
	it('saves a picked reader, and clears it when tapped again', () => {
		render(<BriefEditor id="w1" initial={blank} />);
		fireEvent.click(pill('Executives'));
		expect(pill('Executives').getAttribute('aria-pressed')).toBe('true');
		fireEvent.click(pill('Executives'));
		expect(sent()).toEqual([{ reader: 'Executives' }, { reader: '' }]);
	});

	it('Other opens a box for their own words, saved when they leave it, and replaces a picked reader', () => {
		render(<BriefEditor id="w1" initial={{ ...blank, reader: 'Sales' }} />);
		expect(screen.queryByLabelText('Who reads it, in your words')).toBeNull();
		fireEvent.click(pill('Other'));
		const box = screen.getByLabelText('Who reads it, in your words');
		fireEvent.change(box, { target: { value: '  A cloud account lead  ' } });
		fireEvent.blur(box);
		expect(pill('Sales').getAttribute('aria-pressed')).toBe('false');
		expect(sent()).toEqual([{ reader: '' }, { reader: 'A cloud account lead' }]);
	});

	it('opens with Other and its words when the saved reader isn’t one of the list', () => {
		render(<BriefEditor id="w1" initial={{ ...blank, reader: 'My friend at a cloud company' }} />);
		expect(pill('Other').getAttribute('aria-pressed')).toBe('true');
		expect((screen.getByLabelText('Who reads it, in your words') as HTMLInputElement).value).toBe('My friend at a cloud company');
	});

	it('asks what they will decide, in place of what it is for', () => {
		render(<BriefEditor id="w1" initial={{ ...blank, useCase: 'Whether to launch in Q3' }} />);
		expect((screen.getByLabelText('What will they decide?') as HTMLTextAreaElement).value).toBe('Whether to launch in Q3');
	});
});
