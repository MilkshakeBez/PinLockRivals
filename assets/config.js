/* Daily Pin: online crew settings.
   Leave this as null and the game still works: empty seats fill with auto players, and crew codes
   only connect browser tabs on the same device (handy for testing).
   To let friends on different phones play together, create a free Firebase project with a
   Realtime Database and paste its web config here (see README, "Turning on crews"). */
window.DAILYPIN_FIREBASE = null;
/* Example of what it looks like when filled in:
window.DAILYPIN_FIREBASE = {
  apiKey: "AIza...",
  authDomain: "daily-pin.firebaseapp.com",
  databaseURL: "https://daily-pin-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "daily-pin",
  appId: "1:123:web:abc"
};
*/
