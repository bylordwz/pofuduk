// Write the winget manifests of one Pofuduk release, laid out as in microsoft/winget-pkgs.
//
//   node scripts/winget.mjs 0.1.7 [out-dir]
//
// The installer URLs and SHA-256 values come from the published release on GitHub (GITHUB_TOKEN
// is used when set), so the release must be published first. Files land in
// <out-dir>/manifests/i/ipeq32/Pofuduk/<version>/ (out-dir defaults to dist/winget).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ID = 'ipeq32.Pofuduk';
const REPO = 'https://github.com/ipeq32/pofuduk';
const SCHEMA = '1.28.0';
const PUBLISHER = 'Tunahan İPEK';

// electron-builder names the NSIS uninstall key after a v5 UUID of the appId in its own namespace
function productCode(appId) {
  const ns = Buffer.from('50e065bc313411e69bab38c9862bdaf3', 'hex');
  const hash = crypto.createHash('sha1').update(ns).update(Buffer.from(appId, 'utf8')).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function release(version) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'pofuduk-winget' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/ipeq32/pofuduk/releases/tags/v${version}`, { headers });
  if (!res.ok) throw new Error(`v${version}: GitHub answered ${res.status}`);
  const rel = await res.json();
  if (rel.draft) throw new Error(`v${version} is still a draft`);
  const installers = {};
  for (const arch of ['x64', 'arm64']) {
    const name = `Pofuduk-${version}-win-${arch}.exe`;
    const asset = rel.assets.find(a => a.name === name);
    if (!asset || !/^sha256:[0-9a-f]{64}$/.test(asset.digest || '')) throw new Error(`v${version} has no ${name} with a SHA-256 digest`);
    installers[arch] = { url: `${REPO}/releases/download/v${version}/${name}`, sha256: asset.digest.slice(7).toUpperCase() };
  }
  return { installers, date: (rel.published_at || '').slice(0, 10) };
}

function manifests(version, { installers, date }, appId) {
  const header = kind => `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${kind}.${SCHEMA}.schema.json\n\n`;
  const common = `PackageIdentifier: ${ID}\nPackageVersion: ${version}\n`;
  const tail = type => `ManifestType: ${type}\nManifestVersion: ${SCHEMA}\n`;
  return {
    [`${ID}.yaml`]: header('version') + common + 'DefaultLocale: en-US\n' + tail('version'),
    [`${ID}.installer.yaml`]: header('installer') + common +
      'InstallerType: nullsoft\n' +
      'Scope: user\n' +
      'InstallModes:\n- interactive\n- silent\n- silentWithProgress\n' +
      'InstallerSwitches:\n  Custom: /currentuser\n  Upgrade: --updated\n' +
      'UpgradeBehavior: install\n' +
      `ProductCode: ${productCode(appId)}\n` +
      (date ? `ReleaseDate: ${date}\n` : '') +
      'Installers:\n' +
      Object.entries(installers).map(([arch, i]) => `- Architecture: ${arch}\n  InstallerUrl: ${i.url}\n  InstallerSha256: ${i.sha256}\n`).join('') +
      tail('installer'),
    [`${ID}.locale.en-US.yaml`]: header('defaultLocale') + common +
      'PackageLocale: en-US\n' +
      `Publisher: ${PUBLISHER}\n` +
      'PublisherUrl: https://github.com/ipeq32\n' +
      `PublisherSupportUrl: ${REPO}/issues\n` +
      `Author: ${PUBLISHER}\n` +
      'PackageName: Pofuduk\n' +
      'PackageUrl: https://pofuduk.kshup.com/\n' +
      'License: MIT with the Commons Clause (source-available, no selling)\n' +
      `LicenseUrl: ${REPO}/blob/main/LICENSE.md\n` +
      `Copyright: Copyright (c) 2026 ${PUBLISHER}\n` +
      'ShortDescription: A cute panda that lives on your desktop, chats with you and can do tasks on your computer.\n' +
      'Description: |-\n' +
      '  Pofuduk (Pofi for short) is a 3D panda that walks, sits and sleeps on your desktop, plays small games\n' +
      '  and talks with you through Claude Code, Codex, Gemini CLI or a local Ollama model. It can also watch\n' +
      '  your system health and tell you when an AI tool has finished its work.\n' +
      'Moniker: pofuduk\n' +
      'Tags:\n- ai\n- assistant\n- chat\n- claude\n- desktop-pet\n- ollama\n- panda\n' +
      `ReleaseNotesUrl: ${REPO}/releases/tag/v${version}\n` +
      tail('defaultLocale'),
    [`${ID}.locale.tr-TR.yaml`]: header('locale') + common +
      'PackageLocale: tr-TR\n' +
      `Publisher: ${PUBLISHER}\n` +
      'PackageName: Pofuduk\n' +
      'License: MIT ve Commons Clause (kaynak kodu açık, satılamaz)\n' +
      'ShortDescription: Masaüstünde yaşayan, sohbet edebilen ve bilgisayarda iş yapabilen sevimli bir panda.\n' +
      'Description: |-\n' +
      '  Pofuduk (kısaca Pofi) masaüstünde yürüyen, oturan, uyuyan, küçük oyunlar oynayan 3B bir panda.\n' +
      '  Claude Code, Codex, Gemini CLI ya da yerel bir Ollama modeliyle seninle sohbet eder; sistemin\n' +
      '  sağlığına göz kulak olur ve bir yapay zekâ aracı işini bitirince haber verir.\n' +
      `ReleaseNotesUrl: ${REPO}/releases/tag/v${version}\n` +
      tail('locale'),
  };
}

const [version, outArg] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('usage: node scripts/winget.mjs <version> [out-dir]');
  process.exit(2);
}
const appId = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).build.appId;
const out = path.join(outArg || 'dist/winget', 'manifests/i/ipeq32/Pofuduk', version);
fs.mkdirSync(out, { recursive: true });
for (const [name, text] of Object.entries(manifests(version, await release(version), appId))) {
  fs.writeFileSync(path.join(out, name), text);
}
console.log(out);
