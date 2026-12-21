/* Pin Lock Rivals: online crew settings.
   Leave these empty and the game still works: empty seats fill with auto players, and crew codes
   only connect browser tabs on the same device (handy for testing).
   To let friends on different phones play together, paste your Supabase project's URL and
   publishable (or anon) key here. See README, "Turning on crews". Both are safe to publish:
   the rules in supabase/setup.sql are what protect the data. */
// Empty since 21/12/2026: Pin Lock Rivals' Supabase project was deleted to make room for Big Link
// (the free plan allows two projects). Bot races and training work as normal; live races between phones are off.
window.DAILYPIN_SUPABASE = {
  url: '',
  key: ''
};
