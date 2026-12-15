// electron-builder's appxManifestCreated hook (package.json build.appxManifestCreated).
//
// The Microsoft Store refuses a package version whose first number is 0, and Pofuduk's versions
// start with 0. The Store package therefore says (major + 1).minor.patch.0: 0.1.10 becomes
// 1.1.10.0. The order of versions is kept, so every release still counts as newer; the app
// itself, its settings page and its updates keep the real version. Once the mapping is used in
// the Store it must stay: a package version can never go down.
const fs = require('fs');

function storeVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`appx manifest: unexpected version ${version}`);
  return `${Number(m[1]) + 1}.${m[2]}.${m[3]}.0`;
}

async function appxManifestCreated(manifestPath) {
  const xml = fs.readFileSync(manifestPath, 'utf8');
  let found = false;
  const out = xml.replace(/(<Identity\b[^>]*?\bVersion=")([^"]+)(")/, (_, pre, version, post) => { found = true; return pre + storeVersion(version) + post; });
  if (!found) throw new Error('appx manifest: no Identity Version');
  fs.writeFileSync(manifestPath, out);
}

module.exports = appxManifestCreated;
module.exports.default = appxManifestCreated;
module.exports.storeVersion = storeVersion;
