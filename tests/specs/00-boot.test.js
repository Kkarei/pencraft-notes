const { suite, assert } = require('../harness');
suite('Boot', (test) => {
  test('all modules load, no errors, ready < 3s', async ({ device }) => {
    const d = await device();
    const b = await d.eval(() => ({ n: __PENCRAFT_BOOT__.files.length, ms: __PENCRAFT_BOOT__.readyMs, failed: __PENCRAFT_BOOT__.failed }));
    assert.equal(b.failed, null); assert.equal(b.n, await d.eval(() => PENCRAFT_MANIFEST.js.length)); assert.ok(b.ms < 3000, 'boot ' + b.ms + 'ms');
  });
  test('home screen shown with empty state', async ({ device }) => {
    const d = await device();
    assert.ok(await d.eval(() => getComputedStyle(document.getElementById('welcome')).display !== 'none'));
    assert.equal(await d.eval(() => notes.length), 0);
  });
});
