import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const BLOCKING_IMPACTS = new Set(['critical']);

test.describe('Доступность (axe)', () => {
  test('лендинг без критичных нарушений доступности', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blocking = results.violations.filter((violation) =>
      BLOCKING_IMPACTS.has(violation.impact ?? ''),
    );

    if (blocking.length > 0) {
      const summary = blocking
        .map((violation) => `${violation.id}: ${violation.nodes.length} узлов`)
        .join(', ');
      console.warn(`axe критичные нарушения: ${summary}`);
    }

    expect(blocking, 'критичные нарушения доступности на лендинге').toEqual([]);
  });
});
