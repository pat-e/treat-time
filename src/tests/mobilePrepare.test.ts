import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript without type declarations
import * as prepare from '../scripts/mobile-prepare.mjs';
// @ts-expect-error plain JavaScript without type declarations
import { renderPng } from '../scripts/icon-art.mjs';

/** Files of the templates that Capacitor generates the native projects from. */
const template = (archive: string, file: string): string => {
  const assets = path.resolve(import.meta.dirname, '../node_modules/@capacitor/cli/assets');
  return execFileSync('tar', ['-xzOf', path.join(assets, archive), file], { encoding: 'utf8' });
};
const android = (file: string): string => template('android-template.tar.gz', file);
const ios = (file: string): string => template('ios-pods-template.tar.gz', file);
const version = prepare.parseVersion('v1.12.3');

describe('parseVersion', () => {
  it.each([
    ['1.2.3', '1.2.3', '1.2.3', 1_002_003],
    ['v2.0.0', '2.0.0', '2.0.0', 2_000_000],
    ['v1.10.0-rc.1', '1.10.0-rc.1', '1.10.0', 1_010_000],
    ['0.0.0', '0.0.0', '0.0.0', 1],
  ])('reads %s', (text, name, core, code) => {
    expect(prepare.parseVersion(text)).toEqual({ name, core, code });
  });

  it.each(['', 'v1', '1.2', 'main', '1.2.3"; rm', '1.2.1000'])('rejects "%s"', (text) => {
    expect(() => prepare.parseVersion(text)).toThrow('is not a version');
  });
});

describe('native project patches', () => {
  /** Preparing an existing project again must not change it any further. */
  const patched = (patch: (text: string, v?: unknown) => string, text: string): string => {
    const once = patch(text, version);
    expect(patch(once, version)).toBe(once);
    return once;
  };

  it('allow plain http and set the version on Android', () => {
    const manifest = patched(prepare.patchManifest, android('app/src/main/AndroidManifest.xml'));
    expect(manifest.match(/<application\s[^>]*usesCleartextTraffic="true"/g)).toHaveLength(1);
    const gradle = patched(prepare.patchGradle, android('app/build.gradle'));
    expect(gradle).toContain('versionCode 1012003');
    expect(gradle).toContain('versionName "1.12.3"');
    const styles = patched(prepare.patchStyles, android('app/src/main/res/values/styles.xml'));
    expect(styles.match(/statusBarColor">#fff6e3</g)).toHaveLength(1);
  });

  it('keep the Back gesture of Android away from the board', () => {
    const file = 'app/src/main/java/com/getcapacitor/myapp/MainActivity.java';
    const activity = patched(prepare.patchMainActivity, android(file));
    // Capacitor has already put the app id there.
    expect(activity).toMatch(/^package com\.getcapacitor\.myapp;\n/);
    expect(activity.match(/^public class MainActivity extends BridgeActivity \{$/gm)).toHaveLength(1);
    expect(activity).toContain('Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q');
    expect(activity).toContain('view.setSystemGestureExclusionRects(');
    expect(activity).toContain('EXCLUSION_HEIGHT_DP = 200;');
    expect(activity).toContain('webView.goBack();');
    expect(activity).not.toMatch(/immersive|SYSTEM_UI_FLAG|WindowInsetsController/i);
  });

  it('set privacy keys, orientations and the version on iOS', () => {
    const plist = patched(prepare.patchInfoPlist, ios('App/App/Info.plist'));
    expect(plist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
    expect(plist).toMatch(/<key>NSAllowsLocalNetworking<\/key>\s*<true\/>/);
    expect(plist.match(/<key>UISupportedInterfaceOrientations(~ipad)?<\/key>/g)).toHaveLength(2);
    expect(plist.match(/UIInterfaceOrientationPortrait</g)).toHaveLength(2);
    expect(plist.match(/UIInterfaceOrientationPortraitUpsideDown</g)).toHaveLength(1);
    const project = patched(prepare.patchXcodeProject, ios('App/App.xcodeproj/project.pbxproj'));
    expect(project.match(/MARKETING_VERSION = 1\.12\.3;/g)).toHaveLength(2);
    expect(project.match(/CURRENT_PROJECT_VERSION = 1012003;/g)).toHaveLength(2);
  });

  it('fail when the template looks different', () => {
    expect(() => prepare.patchManifest('<manifest/>')).toThrow('Cannot patch');
    expect(() => prepare.patchMainActivity('class MainActivity {}')).toThrow('Cannot patch');
    expect(() => prepare.patchGradle('android {}', version)).toThrow('Cannot patch');
  });
});

describe('icons', () => {
  /** Width, height and colour type: 2 is opaque RGB, 6 has transparency. */
  const header = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20), png[25]];

  it('are opaque unless the cat is cut out', () => {
    expect(header(renderPng(64))).toEqual([64, 64, 2]);
    expect(header(renderPng(64, { layer: 'cat' }))).toEqual([64, 64, 6]);
    expect(header(renderPng(64, { round: true }))).toEqual([64, 64, 6]);
    expect(header(renderPng(40, { height: 60, canvas: '#fff6e3' }))).toEqual([40, 60, 2]);
  });
});
