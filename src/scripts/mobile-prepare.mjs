/**
 * Creates or updates the native project of the mobile app in src/android or src/ios:
 *
 *   npm run mobile:prepare:android
 *   npm run mobile:prepare:ios -- --version 1.2.3
 *
 *   --version <x.y.z>   version of the app, default: the one in package.json. A tag like v1.2.3 works.
 *   --skip-build        use the client that is already in dist/client
 *   --clean             generate the native project from scratch, dropping changes made in Xcode or
 *                       Android Studio
 *
 * The native projects are not part of the repository. Capacitor generates them from its template
 * and this script applies everything that is specific to Treat Time, always with the same result.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { renderPng } from './icon-art.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CREAM = '#fff6e3';

// ---------------------------------------------------------------- versions

/** `v1.2.3-rc.1` → full name, numeric part, and an integer that grows with every release. */
export function parseVersion(text) {
  const match = /^v?((\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:[-+][0-9A-Za-z.+-]+)?)$/.exec(text);
  if (!match) throw new Error(`"${text}" is not a version like 1.2.3`);
  const [major, minor, patch] = match.slice(2).map(Number);
  return {
    name: match[1],
    core: `${major}.${minor}.${patch}`,
    // Android refuses a versionCode of 0.
    code: Math.max(1, major * 1_000_000 + minor * 1000 + patch),
  };
}

// ---------------------------------------------------------------- patches

/** Fails loudly when the template of a new Capacitor version looks different. */
function replace(text, pattern, value) {
  if (text.search(pattern) < 0) throw new Error(`Cannot patch the template: ${pattern} not found`);
  return text.replace(pattern, value);
}

/** Lets the app talk to a home server without HTTPS. */
export function patchManifest(xml) {
  const clean = xml.replace(/\s*android:usesCleartextTraffic="[^"]*"/, '');
  return replace(clean, /<application\b/, '$&\n        android:usesCleartextTraffic="true"');
}

export function patchGradle(gradle, version) {
  const text = replace(gradle, /versionCode \d+/, `versionCode ${version.code}`);
  return replace(text, /versionName "[^"]*"/, `versionName "${version.name}"`);
}

/** System bars and splash screen in the colour of the app instead of Capacitor's blue. */
export function patchStyles(xml) {
  const items = {
    'AppTheme.NoActionBar': {
      'android:statusBarColor': CREAM,
      'android:navigationBarColor': CREAM,
      'android:windowLightStatusBar': 'true',
    },
    'AppTheme.NoActionBarLaunch': { windowSplashScreenBackground: CREAM },
  };
  let text = xml;
  for (const [style, values] of Object.entries(items)) {
    for (const [name, value] of Object.entries(values)) {
      text = text.replace(new RegExp(`\\s*<item name="${name}">[^<]*</item>`), '');
      text = replace(
        text,
        new RegExp(`<style name="${style.replace('.', '\\.')}"[^>]*>`),
        `$&\n        <item name="${name}">${value}</item>`,
      );
    }
  }
  return text;
}

function plistValue(value, indent = '\t') {
  if (typeof value === 'boolean') return `${indent}<${value}/>`;
  if (typeof value === 'string') return `${indent}<string>${value}</string>`;
  const lines = Array.isArray(value)
    ? value.map((v) => plistValue(v, `${indent}\t`))
    : Object.entries(value).map(([k, v]) => `${indent}\t<key>${k}</key>\n${plistValue(v, `${indent}\t`)}`);
  const tag = Array.isArray(value) ? 'array' : 'dict';
  return `${indent}<${tag}>\n${lines.join('\n')}\n${indent}</${tag}>`;
}

const ORIENTATIONS = ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight'].map(
  (name) => `UIInterfaceOrientation${name}`,
);

const INFO = {
  // Only the encryption that is built into iOS (HTTPS), so App Store Connect need not ask.
  ITSAppUsesNonExemptEncryption: false,
  // Plain http, but only inside the home network. Public addresses need HTTPS.
  NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
  NSLocalNetworkUsageDescription:
    'Treat Time only uses your network to sync with a home server that you connect in the settings.',
  UISupportedInterfaceOrientations: ORIENTATIONS.filter((name) => !name.endsWith('UpsideDown')),
  'UISupportedInterfaceOrientations~ipad': ORIENTATIONS,
};

export function patchInfoPlist(plist) {
  let text = plist;
  for (const [key, value] of Object.entries(INFO)) {
    // The value is a single tag, or everything up to the closing tag on the same level.
    const old = new RegExp(
      `\\n\\t<key>${key}</key>\\n\\t(?:<(?:true|false)/>|<string>[^<]*</string>|<(array|dict)>[\\s\\S]*?\\n\\t</\\1>)`,
    );
    text = text.replace(old, '');
    text = replace(text, /\n<\/dict>\s*<\/plist>\s*$/, `\n\t<key>${key}</key>\n${plistValue(value)}$&`);
  }
  return text;
}

/** Info.plist takes its version numbers from the project. */
export function patchXcodeProject(project, version) {
  const text = replace(project, /MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version.core};`);
  return replace(
    text,
    /CURRENT_PROJECT_VERSION = [^;]+;/g,
    `CURRENT_PROJECT_VERSION = ${version.code};`,
  );
}

// ---------------------------------------------------------------- images

/** The cat without its background, small enough to survive every launcher's icon mask. */
const ADAPTIVE_CAT = { layer: 'cat', view: [256 - 409, 292 - 409, 818] };

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

function writeAndroidIcons(res) {
  for (const [density, factor] of Object.entries(DENSITIES)) {
    const write = (name, dp, options) =>
      fs.writeFileSync(path.join(res, `mipmap-${density}`, name), renderPng(dp * factor, options));
    write('ic_launcher.png', 48);
    write('ic_launcher_round.png', 48, { round: true });
    write('ic_launcher_foreground.png', 108, ADAPTIVE_CAT);
    write('ic_launcher_background.png', 108, { layer: 'background' });
  }
  for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    fs.writeFileSync(
      path.join(res, 'mipmap-anydpi-v26', name),
      `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`,
    );
  }
}

/** Replaces the splash screens of the template with the icon on a plain page of the same size. */
function writeSplashScreens(files) {
  const rendered = new Map();
  for (const file of files) {
    const png = fs.readFileSync(file);
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const key = `${width}x${height}`;
    if (!rendered.has(key)) {
      const scale = 512 / (Math.min(width, height) * 0.25);
      const view = [256 - (width * scale) / 2, 256 - (height * scale) / 2, width * scale];
      rendered.set(key, renderPng(width, { height, view, canvas: CREAM }));
    }
    fs.writeFileSync(file, rendered.get(key));
  }
}

const findFiles = (dir, pattern) =>
  fs
    .readdirSync(dir, { recursive: true })
    .filter((name) => pattern.test(path.basename(name)))
    .map((name) => path.join(dir, name));

// ---------------------------------------------------------------- main

function run(command, ...args) {
  console.log(`> ${command} ${args.join(' ')}`);
  const shell = process.platform === 'win32';
  const { status, error } = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', shell });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}

function patchFile(file, patch, version) {
  fs.writeFileSync(file, patch(fs.readFileSync(file, 'utf8'), version));
}

function prepareAndroid(version) {
  const main = path.join(ROOT, 'android/app/src/main');
  const res = path.join(main, 'res');
  patchFile(path.join(main, 'AndroidManifest.xml'), patchManifest);
  patchFile(path.join(res, 'values/styles.xml'), patchStyles);
  patchFile(path.join(ROOT, 'android/app/build.gradle'), patchGradle, version);
  writeAndroidIcons(res);
  writeSplashScreens(findFiles(res, /^splash\.png$/));
}

function prepareIos(version) {
  const app = path.join(ROOT, 'ios/App/App');
  const assets = path.join(app, 'Assets.xcassets');
  patchFile(path.join(app, 'Info.plist'), patchInfoPlist);
  patchFile(path.join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj'), patchXcodeProject, version);
  fs.writeFileSync(path.join(assets, 'AppIcon.appiconset/AppIcon-512@2x.png'), renderPng(1024));
  writeSplashScreens(findFiles(assets, /^splash.*\.png$/));
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      version: { type: 'string' },
      'skip-build': { type: 'boolean' },
      clean: { type: 'boolean' },
    },
  });
  const [platform] = positionals;
  if (positionals.length !== 1 || !['android', 'ios'].includes(platform)) {
    throw new Error('Usage: mobile-prepare.mjs <android|ios> [--version x.y.z] [--skip-build] [--clean]');
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = parseVersion(values.version || manifest.version);

  if (!values['skip-build']) run('npm', 'run', 'build:standalone');
  const project = path.join(ROOT, platform);
  if (values.clean) fs.rmSync(project, { recursive: true, force: true });
  run('npx', 'cap', fs.existsSync(project) ? 'sync' : 'add', platform);
  if (platform === 'android') prepareAndroid(version);
  else prepareIos(version);
  console.log(`src/${platform} is ready: Treat Time ${version.name} (build ${version.code})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
