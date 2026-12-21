#!/usr/bin/env bash
# Run from the AWS checkout as ubuntu after pulling the upload route.
set -euo pipefail
cd "$(dirname "$0")/../backend"
test -f .env
command -v pm2 >/dev/null
grep -q CLOUDINARY_API_SECRET routes/imagekitRoute.js
CLOUDINARY_API_KEY="${CLOUDINARY_API_KEY:-995162465159198}"
echo "Cloudinary ekj3ck7y uses API key $CLOUDINARY_API_KEY."
read -rsp 'Paste the API SECRET only, then press Enter (typing is hidden): ' CLOUDINARY_API_SECRET
echo
export CLOUDINARY_API_KEY CLOUDINARY_API_SECRET
node --input-type=module <<'JS'
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const api_key = process.env.CLOUDINARY_API_KEY.trim();
let api_secret = process.env.CLOUDINARY_API_SECRET.trim();
if (!api_secret || api_secret === api_key || !/^[\w-]+$/.test(api_secret)) {
  throw Error('Paste only the API secret from Cloudinary, without quotes or commas.');
}
const verified = value => createHash('sha256').update(value).digest('hex').startsWith('6db9716fe156');
if (api_secret.length === 54) {
  const half = api_secret.slice(0, 27);
  const alternating = [...api_secret].filter((_, i) => i % 2 === 0).join('');
  const single = [half, alternating].find(value => verified(value) &&
    (value + value === api_secret || [...value].map(c => c + c).join('') === api_secret));
  if (single) {
    api_secret = single;
    console.log('Duplicate paste detected. Checking one copy with Cloudinary.');
  }
}
const matches = verified(api_secret);
console.log(matches ? 'Input matches the previously verified secret.' :
  'Input differs from the previously verified secret (' + api_secret.length + ' characters received). Checking for a rotated secret.');
let response;
try {
  response = await fetch('https://api.cloudinary.com/v1_1/ekj3ck7y/ping', {
    headers: { Authorization: 'Basic ' + Buffer.from(api_key + ':' + api_secret).toString('base64') },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
} catch (error) {
  console.error('AWS could not reach Cloudinary.', error.cause?.code || error.name, 'Configuration unchanged.');
  process.exit(1);
}
if (!response.ok || (await response.json().catch(() => null))?.status !== 'ok') {
  console.error('Cloudinary verification failed. HTTP', response.status, 'Configuration unchanged.');
  process.exit(1);
}
console.log('Cloudinary verified. Saving backend settings.');
const original = fs.readFileSync('.env', 'utf8');
const lines = original.split(/\r?\n/).filter(line => !/^\s*(export\s+)?CLOUDINARY_API_(KEY|SECRET)\s*=/.test(line));
lines.push('CLOUDINARY_API_KEY=' + api_key, 'CLOUDINARY_API_SECRET=' + api_secret, '');
const temp = '.env.cloudinary-' + process.pid;
fs.writeFileSync(temp, lines.join('\n'), { mode: 0o600, flag: 'wx' });
fs.renameSync(temp, '.env');
JS
unset CLOUDINARY_API_KEY CLOUDINARY_API_SECRET
pm2 restart ecosystem.config.cjs --only choicetime-backend --update-env
