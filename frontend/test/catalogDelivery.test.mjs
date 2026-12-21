import assert from 'node:assert/strict';
import test from 'node:test';
import copies from '../src/utils/catalogMirror.json' with { type: 'json' };
import { withBackup, preferredCatalogUrl, retryCatalogImage } from '../src/utils/catalogDelivery.js';

const source = 'https://ik.imagekit.io/sujatha8979/';
const [a, b] = Object.keys(copies);
const image = src => ({ tagName: 'IMG', src, dataset: {}, addEventListener() {} });
function fail(target) {
  let stopped = false;
  retryCatalogImage({ target, stopImmediatePropagation() { stopped = true; } });
  return stopped;
}

test('new product URLs carry an ImageKit backup and reject foreign hosts', () => {
  const url = 'https://res.cloudinary.com/ekj3ck7y/image/upload/v1/choicetime/products/test.jpg';
  const backup = source + 'uploads/test.jpg';
  const stored = withBackup(url, backup);
  assert.equal(preferredCatalogUrl(stored), stored);
  const img = image(stored);
  assert.ok(fail(img));
  assert.equal(img.src, backup);
  assert.equal(fail(img), false);
  assert.equal(withBackup(url, 'https://example.com/image.jpg'), url);
  assert.equal(fail(image(source + 'unmapped.jpg')), false);
});

test('all migrated photos default to Cloudinary and recover on timeout', t => {
  let now = Date.now() + 600000;
  t.mock.method(Date, 'now', () => now);
  for (const [path, url] of Object.entries(copies)) {
    assert.equal(preferredCatalogUrl(source + path), url);
    assert.equal(preferredCatalogUrl('https://ik.imagekit.io/sumitbvalorant/' + path), url);
  }
  for (const path of [a, b]) {
    const img = image(copies[path]);
    assert.ok(fail(img));
    assert.ok(img.src.startsWith('https://ik.imagekit.io/'));
    assert.equal(fail(img), false);
    assert.equal(img.dataset.imageFallbackOriginal, img.src);
  }
  const reverse = image(preferredCatalogUrl(source + b));
  assert.ok(reverse.src.startsWith('https://ik.imagekit.io/'));
  assert.ok(fail(reverse));
  assert.equal(reverse.src, copies[b]);
  assert.equal(fail(reverse), false);
  now += 300001;
  assert.equal(preferredCatalogUrl(source + a), copies[a]);
});
