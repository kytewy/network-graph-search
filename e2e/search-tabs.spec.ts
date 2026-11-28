import { expect, test } from '@playwright/test';
import { search } from './helpers';

test('each search opens a tab: switch back to one, close one, reopen it from ▾', async ({ page }) => {
	await search(page, 'AI regulation');
	const box = page.getByPlaceholder(/Search across/);
	await box.fill('model risk');
	await box.press('Enter');
	const tabs = page.getByRole('tablist', { name: 'Searches' });
	await expect(tabs.getByRole('tab', { name: 'model risk' })).toHaveAttribute('aria-selected', 'true');

	// Clicking a tab brings that search back
	await tabs.getByRole('tab', { name: 'AI regulation' }).click();
	await expect(tabs.getByRole('tab', { name: 'AI regulation' })).toHaveAttribute('aria-selected', 'true');
	await expect(box).toHaveValue('AI regulation');

	// × closes a tab; ▾ still lists it, and picking it opens it again
	await page.getByRole('button', { name: 'Close model risk' }).click();
	await expect(tabs.getByRole('tab', { name: 'model risk' })).toHaveCount(0);
	await page.getByRole('button', { name: 'All searches' }).click();
	await page.getByRole('menuitem', { name: /model risk/ }).click();
	await expect(tabs.getByRole('tab', { name: 'model risk' })).toHaveAttribute('aria-selected', 'true');
});
