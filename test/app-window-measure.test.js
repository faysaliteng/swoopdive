'use strict';
/** No page of the window has something over its edge, on top of something else, too pale, without a name, or running the wrong way: measured in the real page. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
require('./helpers/window-measure').pages(1);

test('window: looking at it again asks for the state only when all scripts of the page are there', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'app.js'), 'utf8'); assert.match(js, /addEventListener\('focus', \(\) => \{ if \(document\.readyState !== 'loading'\) refresh\(\); \}\)/);
});
