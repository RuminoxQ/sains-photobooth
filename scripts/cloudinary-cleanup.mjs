// Deletes photobooth uploads (tag "photobooth") older than MAX_AGE_HOURS from Cloudinary.
// Runs from .github/workflows/cloudinary-cleanup.yml. Needs the secrets
// CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.
const cloud = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const key = (process.env.CLOUDINARY_API_KEY || '').trim();
const secret = (process.env.CLOUDINARY_API_SECRET || '').trim();
const tag = process.env.TAG || 'photobooth';
const hours = Number(process.env.MAX_AGE_HOURS || 24);
const dryRun = /^(1|true|yes)$/i.test(process.env.DRY_RUN || '');
const base = (process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com/v1_1') + '/' + encodeURIComponent(cloud);

if (!cloud || !key || !secret) {
  console.log('::warning::Auto-delete is not set up yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the repo: Settings › Secrets and variables › Actions.');
  process.exit(0);
}
const auth = 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64');
async function call(method, path) {
  const r = await fetch(base + path, { method, headers: { Authorization: auth } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} → ${r.status} ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

const cutoff = Date.now() - hours * 3600e3;
let total = 0, kept = 0, newest = 0, oldestKept = Infinity;
for (const rt of ['image', 'video', 'raw']) {
  const old = [];
  let cursor = '';
  do {
    const q = new URLSearchParams({ max_results: '500' });
    if (cursor) q.set('next_cursor', cursor);
    const j = await call('GET', `/resources/${rt}/tags/${encodeURIComponent(tag)}?${q}`);
    for (const a of j.resources || []) {
      if (a.type !== 'upload') continue;
      const t = Date.parse(a.created_at);
      if (t < cutoff) old.push(a.public_id); else { kept++; newest = Math.max(newest, t); oldestKept = Math.min(oldestKept, t); }
    }
    cursor = j.next_cursor || '';
  } while (cursor);
  if (!old.length) continue;
  console.log(`${rt}: ${old.length} older than ${hours} h${dryRun ? ' (dry run, not deleting)' : ''}`);
  if (dryRun) { old.forEach((id) => console.log('  would delete', id)); continue; }
  for (let i = 0; i < old.length; i += 100) {
    const q = new URLSearchParams({ invalidate: 'true' });
    old.slice(i, i + 100).forEach((id) => q.append('public_ids[]', id));
    const j = await call('DELETE', `/resources/${rt}/upload?${q}`);
    const done = Object.values(j.deleted || {}).filter((v) => v === 'deleted').length;
    total += done;
  }
}
console.log(dryRun ? 'Dry run finished.' : `Deleted ${total} file${total === 1 ? '' : 's'} older than ${hours} hours.`);
if (kept) {
  const h = (t) => ((Date.now() - t) / 3600e3).toFixed(1);
  console.log(`${kept} photobooth file${kept === 1 ? '' : 's'} still under ${hours} h old (oldest ${h(oldestKept)} h, newest ${h(newest)} h) — deleted once they pass ${hours} h.`);
} else console.log('No photobooth files left in Cloudinary.');
// Files uploaded before tagging was added (30 Nov 2026) have no tag, so they are never touched. Count them for info.
try {
  let untagged = 0, cur = ''; const byDay = {};
  do {
    const q = new URLSearchParams({ max_results: '500', type: 'upload', tags: 'true' }); if (cur) q.set('next_cursor', cur);
    const j = await call('GET', `/resources/image?${q}`);
    for (const a of j.resources || []) if (!(a.tags || []).includes(tag)) { untagged++; const d = new Date(Date.parse(a.created_at) + 8 * 3600e3).toISOString().slice(0, 10); byDay[d] = (byDay[d] || 0) + 1; }
    cur = j.next_cursor || '';
  } while (cur);
  if (untagged) console.log(`${untagged} other image${untagged === 1 ? '' : 's'} in the account without the "${tag}" tag (e.g. uploaded before auto-delete was set up) — left alone. By day (UTC+8): ${Object.entries(byDay).sort().map(([d, n]) => d + ': ' + n).join(', ')}`);
} catch (e) { console.log('Could not count untagged images:', e.message); }
