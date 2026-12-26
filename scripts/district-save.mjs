// Install a legacy save in an isolated offline Playwright page. No runtime unlock switch.
export async function districtSave(page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      'permit-denied.county-progress.v1',
      JSON.stringify({
        cleared: ['PA', 'IL', 'CO', 'CA'].flatMap((code) =>
          Array.from({ length: 7 }, (_, i) => 'US-' + code + '#' + (i + 1)),
        ),
      }),
    ),
  );
}
