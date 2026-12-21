import assert from 'node:assert/strict';
import test from 'node:test';
import copies from '../src/utils/catalogMirror.json' with { type: 'json' };
import { preferredCatalogUrl, retryCatalogImage } from '../src/utils/catalogDelivery.js';

const source = 'https://ik.imagekit.io/sujatha8979/';
const [a, b] = Object.keys(copies);
const image = src => ({ tagName: 'IMG', src, dataset: {}, addEventListener() {} });
function fail(target) {
  let stopped = false;
  retryCatalogImage({ target, stopImmediatePropagation() { stopped = true; } });
  return stopped;
}

test('switches after two distinct failures, retries ImageKit if Cloudinary fails', () => {
  assert.ok(a && b);
  const first = image(source + a);
  assert.ok(fail(first));
  assert.equal(first.src, copies[a]);
  assert.equal(preferredCatalogUrl(source + b), source + b);
  assert.ok(fail(image(source + b)));
  assert.equal(preferredCatalogUrl(source + a), copies[a]);
  const reverse = image(copies[b]);
  assert.ok(fail(reverse));
  assert.equal(reverse.src, source + b);
  assert.equal(fail(reverse), false);
  assert.equal(preferredCatalogUrl(source + a), source + a);
});

test('preserves legacy fallback and leaves unmapped URLs alone', () => {
  const img = image(source + a);
  assert.ok(fail(img));
  assert.equal(fail(img), false);
  assert.equal(img.dataset.imageFallbackOriginal, source + a);
  assert.equal(fail(image(source + 'unmapped.jpg')), false);
  assert.equal(fail(image('https://example.com/' + a)), false);
});
