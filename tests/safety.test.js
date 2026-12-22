const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), code = (f) => rd(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
test('page code has nothing for final submit, declaration, accept or reject', () => assert.doesNotMatch(code('content/portal.js'), /final|declar|accept|reject/i));
test('only talks to the portal and GitHub', () => assert.deepEqual(JSON.parse(rd('manifest.json')).host_permissions, ['https://loginzed.msme.gov.in/*', 'https://api.github.com/*']));
test('every remark is filled in', () => { const z = require('../lib/remarks.js'); assert.equal(Object.keys(z.remarks).length, 75); Object.values(z.remarks).concat(z.alt31, z.final).forEach((r) => assert(r.length > 40)); });
