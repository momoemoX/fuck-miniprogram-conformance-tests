// Set fixtureUrl/socketUrl to addresses reachable from the runtime to include HTTP and
// WebSocket cases. driver is set by tools/devtools/run.cjs, which performs the touch
// input that driver-profile cases request (see cases/driver.js); without it those cases
// are left out of the run. profile names a derived app configuration built by
// tools/profiles/build.cjs (only --profile runs set it) and gates the cases that cannot
// run against the default app.json, such as the native tabBar controls.
module.exports = { fixtureUrl: "", socketUrl: "", testAppId: "", driver: false, profile: "", strictWebContracts: false };
