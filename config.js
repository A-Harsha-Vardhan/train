// Optional defaults for local or static hosting.
// You can also enter and save these directly in the app's API Settings UI (stored in localStorage).
window.APP_CONFIG = {
  // Get your key from https://railradar.in/docs (starts with rg_)
  RAILRADAR_API_KEY: 'rg_65cdbde91ac242cb9853b04ddce047de',
  // Origin station (Vijayawada Junction)
  ORIGIN_STATION: { code: 'BZA', name: 'Vijayawada' },
  // Destination tabs
  DESTINATIONS: [
    { name: 'Palakollu', code: 'PKO' },
    { name: 'Bhimavaram Junction', code: 'BVRM' },
    { name: 'Bhimavaram Town', code: 'BVRT' }
  ]
};
