// Test profiles only. Exercise the existing save loader without a runtime override.
export async function ottawaSave(page, includeDC = false) {
  await page.addInitScript(
    (dc) =>
      localStorage.setItem(
        'permit-denied.county-progress.v1',
        JSON.stringify({
          cleared: [
            'CA-YT',
            'CA-NT',
            'CA-MB',
            'CA-QC',
            'CA-PE',
            'CA-NL',
            ...(dc ? ['US-PA', 'US-IL', 'US-CO', 'US-CA'] : []),
          ].flatMap((code) => Array.from({ length: 7 }, (_, i) => code + '#' + (i + 1))),
        }),
      ),
    includeDC,
  );
}
