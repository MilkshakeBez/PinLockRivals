/* Daily Pin: online crew settings.
   Leave these empty and the game still works: empty seats fill with auto players, and crew codes
   only connect browser tabs on the same device (handy for testing).
   To let friends on different phones play together, paste your Supabase project's URL and
   publishable (or anon) key here. See README, "Turning on crews". Both are safe to publish:
   the rules in supabase/setup.sql are what protect the data. */
window.DAILYPIN_SUPABASE = {
  url: '',   // e.g. 'https://abcdefghijkl.supabase.co'
  key: ''    // e.g. 'sb_publishable_...' or the long 'eyJ...' anon key
};
