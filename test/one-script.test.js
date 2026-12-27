'use strict';
/** What a part that listens writes down stands in one script a word. A sentence of a user came with Hindi vowels in Bengali words. */
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const { oneScript } = require('../app/lib/one-script'); const DEVA = /[\u0900-\u0963]/;
test('one script: a sign out of the neighbour script is put right', () => {
  const t = oneScript('ন্যাচার\u093Eল বাংলা কথা বল সেট\u093F\u0902 থেকে', 'bn'); assert.strictEqual(t, 'ন্যাচারাল বাংলা কথা বল সেটিং থেকে'); assert.doesNotMatch(t, DEVA); assert.strictEqual(oneScript('\u0935াংলা'), 'বাংলা', 'a letter that Bengali has not'); assert.strictEqual(oneScript('नमस्त\u09C7 दोस्त', 'hi'), 'नमस्ते दोस्त');
});
test('one script: whole words of another language, and everything else, stay as they are', () => {
  for (const t of ['ফেসবুক খোলো।', 'हেল্লো'.replace('ह', 'হ') + ' दोस्त कैसे हो।', 'open YouTube', 'আমি Facebook खोलो বললাম', '', 'مرحبا', 'வணக்கம் ভাই', 'क्‍ष']) assert.strictEqual(oneScript(t, 'bn'), t); assert.strictEqual(oneScript(null), '');
});
