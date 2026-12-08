#!/usr/bin/env node
/*
 * Chrome Web Store publisher (API v2). No dependencies; Node 18+.
 *
 *   node tools/cws.mjs upload <zip>        upload a package to the existing item, wait for processing
 *   node tools/cws.mjs publish [--staged]  submit the uploaded draft for review
 *   node tools/cws.mjs status              print the item's current status
 *   node tools/cws.mjs token-check         verify credentials can mint a token (prints nothing secret)
 *
 * Required env:
 *   CWS_PUBLISHER_ID   Developer Dashboard > Publisher > Settings
 *   CWS_EXTENSION_ID   the 32-character item ID
 *
 * Auth, one of:
 *   CWS_SERVICE_ACCOUNT_JSON                         service account key JSON (recommended)
 *   CWS_CLIENT_ID + CWS_CLIENT_SECRET + CWS_REFRESH_TOKEN   OAuth refresh token
 *
 * The API cannot create items: the very first version must be uploaded by hand in the dashboard.
 */
import { readFile } from 'node:fs/promises';
import { createSign } from 'node:crypto';

const API = 'https://chromewebstore.googleapis.com';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';

const env = (k, required = true) => {
  const v = (process.env[k] || '').trim();
  if (!v && required) die(`Missing env ${k}`);
  return v;
};
function die(msg, extra) {
  console.error(`✖ ${msg}`);
  if (extra !== undefined) console.error(typeof extra === 'string' ? extra : JSON.stringify(extra, null, 2));
  process.exit(1);
}
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params)
  });
  const body = await res.json().catch(() => ({}));
  // Never echo the request: it carries secrets. The error body from Google does not.
  if (!res.ok || !body.access_token) die(`Token exchange failed (HTTP ${res.status})`, body.error_description || body.error || body);
  return body.access_token;
}

async function accessToken() {
  const sa = env('CWS_SERVICE_ACCOUNT_JSON', false);
  if (sa) {
    let key;
    try {
      key = JSON.parse(sa);
    } catch {
      die('CWS_SERVICE_ACCOUNT_JSON is not valid JSON');
    }
    if (!key.client_email || !key.private_key) die('Service account JSON lacks client_email/private_key');
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = b64url(JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
    const sig = b64url(createSign('RSA-SHA256').update(`${header}.${claims}`).sign(key.private_key));
    return postForm(TOKEN_URL, { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${sig}` });
  }
  const id = env('CWS_CLIENT_ID', false);
  const secret = env('CWS_CLIENT_SECRET', false);
  const refresh = env('CWS_REFRESH_TOKEN', false);
  if (!(id && secret && refresh)) die('No credentials: set CWS_SERVICE_ACCOUNT_JSON, or CWS_CLIENT_ID + CWS_CLIENT_SECRET + CWS_REFRESH_TOKEN');
  return postForm(TOKEN_URL, { client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' });
}

const itemPath = () => `publishers/${env('CWS_PUBLISHER_ID')}/items/${env('CWS_EXTENSION_ID')}`;

async function call(token, method, url, { body, json } = {}) {
  const headers = { authorization: `Bearer ${token}` };
  if (json !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(url, { method, headers, body: json !== undefined ? JSON.stringify(json) : body });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) die(`${method} ${url.replace(API, '')} → HTTP ${res.status}`, data.error || data);
  return data;
}

const fetchStatus = (token) => call(token, 'GET', `${API}/v2/${itemPath()}:fetchStatus`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function upload(zipPath) {
  if (!zipPath) die('Usage: cws.mjs upload <zip>');
  const zip = await readFile(zipPath);
  const token = await accessToken();
  console.log(`→ Uploading ${zipPath} (${(zip.length / 1024).toFixed(1)} KiB) to ${env('CWS_EXTENSION_ID')}`);
  const res = await call(token, 'POST', `${API}/upload/v2/${itemPath()}:upload`, { body: zip });
  let state = res.uploadState;
  // Docs disagree on the in-progress spelling; the UploadState enum says IN_PROGRESS.
  for (let i = 0; (state === 'IN_PROGRESS' || state === 'UPLOAD_IN_PROGRESS') && i < 30; i++) {
    await sleep(5000);
    state = (await fetchStatus(token)).lastAsyncUploadState;
    console.log(`  … ${state}`);
  }
  if (state !== 'SUCCEEDED') die(`Upload did not succeed (state: ${state}). Common causes: version not higher than the last upload, or a manifest error.`, res);
  console.log(`✔ Uploaded version ${res.crxVersion || '(see dashboard)'}`);
}

async function publish(staged) {
  const token = await accessToken();
  const res = await call(token, 'POST', `${API}/v2/${itemPath()}:publish`, {
    json: { publishType: staged ? 'STAGED_PUBLISH' : 'DEFAULT_PUBLISH' }
  });
  for (const w of (res.warningInfo && res.warningInfo.warnings) || []) console.log(`⚠ ${w.reason}: ${w.description}`);
  if (res.state === 'REJECTED' || res.state === 'CANCELLED') die(`Publish returned state ${res.state}`, res);
  console.log(`✔ Submitted. State: ${res.state}${staged ? ' (will wait for you to publish after approval)' : ' (goes live automatically once approved)'}`);
}

async function status() {
  const s = await fetchStatus(await accessToken());
  const rev = (r) => (r ? `${r.state} ${(r.distributionChannels || []).map((c) => `v${c.crxVersion}@${c.deployPercentage}%`).join(', ')}` : '—');
  console.log(`published: ${rev(s.publishedItemRevisionStatus)}`);
  console.log(`submitted: ${rev(s.submittedItemRevisionStatus)}`);
  console.log(`last upload: ${s.lastAsyncUploadState || '—'}`);
  if (s.takenDown) console.log('✖ TAKEN DOWN for a policy violation — check the dashboard.');
  if (s.warned) console.log('⚠ Policy warning on file — check the dashboard.');
}

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'upload':
    await upload(args[0]);
    break;
  case 'publish':
    await publish(args.includes('--staged'));
    break;
  case 'status':
    await status();
    break;
  case 'token-check':
    await accessToken();
    console.log('✔ Credentials minted an access token.');
    break;
  default:
    die('Usage: cws.mjs upload <zip> | publish [--staged] | status | token-check');
}
