'use strict';
/** What scripts/mac-sign.js has to know about an app with helper apps and frameworks in it, as SwoopDive was up to 0.12.4. The one of today has tiny/pack/mac/sign.config.js. */
const path = require('path'); const { execFileSync } = require('child_process');

module.exports = {
  /** Which program may do what: the first line that fits its path in the app. A program that no line names gets nothing: it needs nothing. */
  entitlements: [[/^$/, 'app/icons/apple/app.plist'], [/^Contents\/Frameworks\/SwoopDive Helper[^/]*\.app$/, 'app/icons/apple/helper.plist']],
  /** The .dmg of a release, out of the finished app; nothing in the app changes. */
  pack(app, out) {
    const value = (k) => execFileSync('plutil', ['-extract', k, 'raw', '-o', '-', path.join(app, 'Contents', 'Info.plist')], { encoding: 'utf8' }).trim(); const { version } = require('../app/package.json');
    if (value('CFBundleShortVersionString') !== version) throw Object.assign(new Error(`The app is version ${value('CFBundleShortVersionString')}, and this source is ${version}: take the source of that version.`), { said: true });
    return [require('../tiny/pack/mac').disk(app, out)];
  },
};
