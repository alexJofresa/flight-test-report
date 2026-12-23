// Main app or beta app? Both are built from the same code; the beta is published at an address
// containing "-beta" (alexjofresa.github.io/flight-test-report-beta/). The beta keeps its own
// database, settings, offline cache and home-screen icon, so it can never touch the main app's reports.
export const IS_BETA = location.pathname.includes('-beta');
