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
import { v2 as cloud } from 'cloudinary';
const api_key = process.env.CLOUDINARY_API_KEY.trim();
const api_secret = process.env.CLOUDINARY_API_SECRET.trim();
if (!api_secret || api_secret === api_key || !/^[\w-]+$/.test(api_secret)) {
  throw Error('Paste only the API secret from Cloudinary, without quotes or commas.');
}
cloud.config({ cloud_name: 'ekj3ck7y', api_key, api_secret });
try {
  await cloud.api.ping();
} catch {
  throw Error('Cloudinary verification failed. Configuration unchanged.');
}
const original = fs.readFileSync('.env', 'utf8');
const lines = original.split(/\r?\n/).filter(line => !/^\s*(export\s+)?CLOUDINARY_API_(KEY|SECRET)\s*=/.test(line));
lines.push('CLOUDINARY_API_KEY=' + api_key, 'CLOUDINARY_API_SECRET=' + api_secret, '');
const temp = '.env.cloudinary-' + process.pid;
fs.writeFileSync(temp, lines.join('\n'), { mode: 0o600, flag: 'wx' });
fs.renameSync(temp, '.env');
JS
unset CLOUDINARY_API_KEY CLOUDINARY_API_SECRET
pm2 restart ecosystem.config.cjs --only choicetime-backend --update-env
