'use strict';
/** What scripts/mac-sign.js has to know about SwoopDive without Electron; scripts/mac-sign-notarize.sh takes this one by itself when there is no Electron in the app. */
module.exports = {
  /** Only two programs have a right: the app may ask for the microphone, and what hears and speaks loads the speech library that it has fetched. The helper gets none. */
  entitlements: [[/^$/, 'tiny/pack/mac/app.plist'], [/^Contents\/MacOS\/swoopdive-speech$/, 'tiny/pack/mac/speech.plist']],
  /** It brings no libraries of its own, so without a certificate too no program has to take those of strangers, but for swoopdive-speech. */
  alone: true,
  /** The .dmg of a release, out of the finished app; nothing in the app changes. */
  pack: (app, out) => [require('../mac').disk(app, out)],
};
