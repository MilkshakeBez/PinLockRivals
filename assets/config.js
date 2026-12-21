/* Pin Lock Rivals: online crew settings.
   Leave these empty and the game still works: empty seats fill with auto players, and crew codes
   only connect browser tabs on the same device (handy for testing).
   To let friends on different phones play together, paste your Supabase project's URL and
   publishable (or anon) key here. See README, "Turning on crews". Both are safe to publish:
   the rules in supabase/setup.sql are what protect the data. */
window.DAILYPIN_SUPABASE = {
  // Shared with Big Link since 21/12/2026 (the free plan allows two projects; Daily Heist has the other).
  // The two games' tables don't overlap: Pin Lock Rivals uses crew_members, crew_days and plays.
  url: 'https://qhtokhkysnnsnmrddoxp.supabase.co',
  key: 'sb_publishable_70BDrqbokj44R9a6h-hwcQ_7vaqdRYI'
};
