import { injectConsent } from "./capture/harness.mjs";

/** Existing game/catalog checks exercise gameplay with a previously recorded
 * refusal. Dedicated privacy checks cover the actual first-visit flow. */
export async function privacyTestSetup(pageOrContext) {
  await injectConsent(pageOrContext, { analytics: "declined" });
}

/** A county can be ready before its first animation frame. Wait for a real
 * arrival or a running clock, then let the drop retire before touching menus. */
export async function finishArrival(page) {
  await page.waitForFunction(() => {
    const skip = document.querySelector('.airlift.arrival button');
    if (skip) {
      skip.click();
      return true;
    }
    return window.__pd?.inspect?.().elapsed > 0;
  });
  await page.locator('.airlift.arrival').waitFor({ state: 'hidden' });
}
