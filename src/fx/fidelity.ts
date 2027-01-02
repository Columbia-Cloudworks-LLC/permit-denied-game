// Opt-in for the uncapped benchmark and interactive stress testing.
// Read once at startup. Never change budgets in response to frame rate.
export const preserveEffects = typeof location !== 'undefined' &&
  new URLSearchParams(location.search).get('preserveEffects') === '1';
