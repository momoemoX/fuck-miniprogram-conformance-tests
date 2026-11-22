// Builds derived project copies for app-level profiles that cannot coexist with the
// default app.json. The suite app needs `tabBar.custom: true` (ROUTE-09 drives the
// custom tab bar), while the native tabBar control APIs (showTabBar/hideTabBar/
// setTabBar*) only exist for an app with a native tabBar. Mini programs have exactly
// one app.json, so the native-tabBar configuration is materialised as a separate
// project copy instead of a second in-repo app.
//
//   node tools/profiles/build.cjs --name native-tabbar [--out /tmp/native-tabbar]
//
// The copy is a normal project the developer tool can open and tools/devtools/run.cjs
// can consume through --project-root (or --profile, which builds and uses it). The
// destination must be outside the repository; without --out the copy stays in the
// system temporary directory and its path is printed.
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");

// Every profile is the repository plus a documented app.json rewrite. Keep the edits
// tiny: a profile that patches behaviour would make its cases test the patch.
const PROFILES = {
  "native-tabbar": {
    summary: "tabBar.custom=false so the native tabBar control APIs are reachable",
    patch(appJson) {
      if (!appJson.tabBar || !Array.isArray(appJson.tabBar.list)) {
        throw new Error("app.json has no tabBar.list to convert into a native tabBar");
      }
      appJson.tabBar.custom = false;
    },
  },
};

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? fallback : value;
}

function build(name, out) {
  const profile = PROFILES[name];
  if (!profile) throw new Error("Unknown profile '" + name + "' (known: " + Object.keys(PROFILES).join(", ") + ")");
  // Copy through a staging directory outside the repository: fs.cpSync refuses to copy a
  // tree into one of its own subdirectories, and the default destination lives under
  // .scratch.
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), "mp-profile-" + name + "-"));
  fs.cpSync(root, staging, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  const appJsonPath = path.join(staging, "app.json");
  const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
  profile.patch(appJson);
  fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + "\n");
  if (!out) {
    // Nobody consumes the copy after the process that built it exits (run.cjs and the gate
    // copy it into their own temporary project first), so do not leak a full repo copy.
    process.on("exit", () => {
      try {
        fs.rmSync(staging, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
    });
    return staging;
  }
  const target = path.resolve(out);
  if (target.startsWith(root + path.sep)) {
    throw new Error("Build the profile outside the repository; " + target + " is inside it");
  }
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.renameSync(staging, target);
  return target;
}

if (require.main === module) {
  const name = option("name", null);
  if (!name) {
    console.error("Pass --name <" + Object.keys(PROFILES).join("|") + ">");
    process.exit(2);
  }
  const out = option("out", null);
  const built = build(name, out);
  console.log("Built profile " + name + " (" + PROFILES[name].summary + ") at " + built);
}

module.exports = { build, PROFILES };
