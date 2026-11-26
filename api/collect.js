// GET /api/collect?q=...  Runs every configured connector, normalises and classifies the results.
import { ISSUES, classify, checkAccess } from './_lib.js';
import { brand24, instagram, youtube, news } from './_connectors.js';

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  const env = process.env;
  const query = String(req.query?.q || env.QUERY || 'wisuda "telkom university" tenda').slice(0, 200);
  const results = await Promise.all([
    brand24(env, ISSUES), instagram(env), youtube(env, query), news(env, query)
  ].map(p => p.catch(e => ({ name: '?', ok: false, error: e.message, items: [] }))));

  const seen = new Set();
  const posts = [];
  for (const r of results) for (const it of r.items) {
    const k = (it.url || '') + '|' + it.text.slice(0, 80);
    if (seen.has(k)) continue; seen.add(k);
    const c = classify(it.text);
    // When Brand24 already labelled the sentiment, use it as a check value.
    let s = c.sentiment;
    if (typeof it.b24sentiment === 'string') s = { positive: Math.max(s, 0.5), negative: Math.min(s, -0.5), neutral: s }[it.b24sentiment] ?? s;
    else if (typeof it.b24sentiment === 'number') s = Math.max(-1, Math.min(1, it.b24sentiment));
    posts.push({ ...it, iss: c.issue, s: +(+s).toFixed(2), st: s < -0.2 ? 'kontra' : s > 0.2 ? 'pro' : 'netral', emo: c.emotion, c: c.confidence });
  }
  posts.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));

  const b = results[0].extra || {};
  let series = b.series && b.series.values.length ? b.series : null;
  if (!series) {
    const days = {};
    for (const p of posts) { const d = (p.time || '').slice(0, 10); if (d) days[d] = (days[d] || 0) + 1; }
    const keys = Object.keys(days).sort();
    if (keys.length) {
      const all = [];
      for (let t = Date.parse(keys[0]); t <= Date.parse(keys[keys.length - 1]); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
      series = { unit: 'hari', labels: all.slice(-60), values: all.slice(-60).map(d => days[d] || 0) };
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    mode: 'live', query, fetchedAt: new Date().toISOString(),
    sources: results.map(r => ({ name: r.name, configured: r.configured, ok: r.ok, count: r.items.length, note: r.note || null, error: r.error || null })),
    posts: posts.slice(0, 300), series, authors: b.authors || [], issueCounts: b.issueCounts || {}
  });
}
