// Read-only connectors. Each returns { name, ok, configured, items, extra, note, error }.
import { fetchJSON, pseudonym } from './_lib.js';

const iso = d => d.toISOString().slice(0, 10);
const range = days => {
  const to = new Date();
  const from = new Date(Date.now() - Math.min(31, Math.max(1, days)) * 864e5);
  return { from: iso(from), to: iso(to) };
};

// ---------- Brand24 (https://api-data.brand24.com, header X-Api-Key) ----------
export async function brand24(env, issues) {
  const key = env.BRAND24_API_KEY, pid = env.BRAND24_PROJECT_ID;
  const out = { name: 'Brand24', configured: !!(key && pid), ok: false, items: [], extra: {} };
  if (!out.configured) { out.note = 'Isi BRAND24_API_KEY dan BRAND24_PROJECT_ID'; return out; }
  const base = 'https://api-data.brand24.com/api-data/v1/project/' + encodeURIComponent(pid);
  const { from, to } = range(+env.BRAND24_DAYS || 14);
  const h = { headers: { 'X-Api-Key': key, Accept: 'application/json' } };
  const q = p => new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== '')).toString();
  const search = env.BRAND24_SEARCH || undefined;

  const [daily, authors, list, ...counts] = await Promise.allSettled([
    fetchJSON(base + '/daily-metrics?' + q({ from, to, search, includeBySource: true }), h),
    fetchJSON(base + '/most-followers?' + q({ date_from: from, date_to: to, sort_by: 'mentions_count', search }), h),
    // Individual mention rows. Brand24 documents a /mentions endpoint; field names are mapped defensively.
    fetchJSON(base + '/mentions?' + q({ date_from: from, date_to: to, search, limit: 200 }), h),
    ...issues.map(i => fetchJSON(base + '/mentions/count?' + q({ date_from: from, date_to: to, search: i.kw.map(k => k.trim()).filter(Boolean).join(' {OR} ') }), h))
  ]);

  const errs = [];
  if (daily.status === 'fulfilled') {
    const days = daily.value?.message?.days || [];
    out.extra.series = { unit: 'hari', labels: days.map(d => d.date), values: days.map(d => d.mentions_count || 0) };
    out.extra.sentiment = days.map(d => d.sentiment || null);
  } else errs.push('daily-metrics: ' + daily.reason.message);

  if (authors.status === 'fulfilled') {
    out.extra.authors = (authors.value?.message?.authors || []).slice(0, 15).map(a => ({
      name: a.name, url: a.url, followers: a.followers_count || 0, mentions: a.mentions_count || 0, reach: a.reach || 0
    }));
  } else errs.push('most-followers: ' + authors.reason.message);

  if (list.status === 'fulfilled') {
    const rows = list.value?.message?.mentions || list.value?.message?.data || list.value?.data || list.value?.message || [];
    for (const m of Array.isArray(rows) ? rows : []) {
      const text = m.text || m.content || m.title || m.description || '';
      if (!text) continue;
      const src = String(m.category || m.source || m.host || 'Brand24');
      out.items.push({
        id: 'b24_' + (m.id || out.items.length), src, conn: 'Brand24', mod: m.category === 'news' ? 'artikel' : 'teks',
        h: m.category === 'news' ? (m.host || m.domain || 'Media') : pseudonym(m.author || m.author_name || m.user_name, src),
        f: m.followers_count || m.author_followers || 0,
        e: (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.interactions || 0),
        text: String(text).slice(0, 600), url: m.url || m.link || '', time: m.date || m.created_date || m.created_at || m.published_at || null,
        b24sentiment: m.sentiment ?? null
      });
    }
  } else errs.push('mentions: ' + list.reason.message);

  out.extra.issueCounts = {};
  counts.forEach((c, i) => { if (c.status === 'fulfilled') out.extra.issueCounts[issues[i].id] = c.value?.message?.total ?? null; });

  out.ok = daily.status === 'fulfilled' || list.status === 'fulfilled';
  if (errs.length) out[out.ok ? 'note' : 'error'] = errs.join(' | ');
  return out;
}

// ---------- Instagram Graph API: hashtag search (Business/Creator account, max 30 hashtags / 7 days) ----------
export async function instagram(env) {
  const token = env.IG_ACCESS_TOKEN, uid = env.IG_USER_ID;
  const tags = String(env.IG_HASHTAGS || 'wisudatelu').split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean).slice(0, 5);
  const out = { name: 'Instagram', configured: !!(token && uid), ok: false, items: [] };
  if (!out.configured) { out.note = 'Isi IG_ACCESS_TOKEN dan IG_USER_ID (akun Business/Creator)'; return out; }
  const v = env.IG_GRAPH_VERSION || 'v25.0';
  const g = 'https://graph.facebook.com/' + v;
  const errs = [];
  for (const tag of tags) {
    try {
      const s = await fetchJSON(`${g}/ig_hashtag_search?user_id=${encodeURIComponent(uid)}&q=${encodeURIComponent(tag)}&access_token=${encodeURIComponent(token)}`);
      const hid = s?.data?.[0]?.id;
      if (!hid) { errs.push('#' + tag + ': tidak ditemukan'); continue; }
      const m = await fetchJSON(`${g}/${hid}/recent_media?user_id=${encodeURIComponent(uid)}&fields=id,caption,media_type,comments_count,like_count,permalink,timestamp&limit=50&access_token=${encodeURIComponent(token)}`);
      for (const x of m?.data || []) {
        if (!x.caption) continue;
        out.items.push({
          id: 'ig_' + x.id, src: 'Instagram', conn: 'Meta Graph API', mod: x.media_type === 'VIDEO' ? 'video' : 'gambar',
          h: 'Akun Instagram (tidak dibagikan API)', f: 0, e: (x.like_count || 0) + (x.comments_count || 0),
          text: String(x.caption).slice(0, 600), url: x.permalink || '', time: x.timestamp || null,
          raw: x.media_type === 'VIDEO' ? 'Video: caption saja; ASR butuh worker terpisah' : 'Gambar: caption saja; OCR butuh worker terpisah'
        });
      }
    } catch (e) { errs.push('#' + tag + ': ' + e.message); }
  }
  out.ok = out.items.length > 0 || errs.length < tags.length;
  if (errs.length) out[out.ok ? 'note' : 'error'] = errs.join(' | ');
  return out;
}

// ---------- YouTube Data API v3 ----------
export async function youtube(env, query) {
  const key = env.YOUTUBE_API_KEY;
  const out = { name: 'YouTube', configured: !!key, ok: false, items: [] };
  if (!key) { out.note = 'Isi YOUTUBE_API_KEY'; return out; }
  try {
    const s = await fetchJSON('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', q: query, type: 'video', maxResults: '15', order: 'date', regionCode: 'ID', relevanceLanguage: 'id', key }));
    const vids = s.items || [];
    for (const v of vids) {
      out.items.push({
        id: 'yt_' + v.id.videoId, src: 'YouTube', conn: 'YouTube Data API', mod: 'video', h: v.snippet.channelTitle || 'Kanal YouTube', f: 0, e: 0,
        text: (v.snippet.title + '. ' + (v.snippet.description || '')).slice(0, 600), url: 'https://www.youtube.com/watch?v=' + v.id.videoId,
        time: v.snippet.publishedAt, raw: 'Judul dan deskripsi; ASR butuh worker terpisah'
      });
    }
    const top = vids.slice(0, 3);
    const cs = await Promise.allSettled(top.map(v => fetchJSON('https://www.googleapis.com/youtube/v3/commentThreads?' + new URLSearchParams({ part: 'snippet', videoId: v.id.videoId, maxResults: '20', order: 'relevance', key }))));
    cs.forEach((c, i) => {
      if (c.status !== 'fulfilled') return;
      for (const t of c.value.items || []) {
        const sn = t.snippet.topLevelComment.snippet;
        out.items.push({
          id: 'ytc_' + t.id, src: 'YouTube', conn: 'YouTube Data API', mod: 'teks', h: pseudonym(sn.authorDisplayName, 'YouTube'), f: 0, e: sn.likeCount || 0,
          text: String(sn.textOriginal || '').slice(0, 600), url: 'https://www.youtube.com/watch?v=' + top[i].id.videoId, time: sn.publishedAt, raw: 'Komentar video'
        });
      }
    });
    out.ok = true;
  } catch (e) { out.error = e.message; }
  return out;
}

// ---------- Google News RSS (no key needed) ----------
const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export function parseRSS(xml) {
  const items = [];
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1], tag = t => (b.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>')) || [])[1];
    items.push({ title: decode(tag('title')), link: decode(tag('link')), pubDate: decode(tag('pubDate')), source: decode(tag('source')) });
  }
  return items;
}

export async function news(env, query) {
  const out = { name: 'Google News', configured: true, ok: false, items: [] };
  try {
    const url = 'https://news.google.com/rss/search?' + new URLSearchParams({ q: query, hl: 'id', gl: 'ID', ceid: 'ID:id' });
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 SemiAutomatic-Issue-Response' } });
    clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const list = parseRSS(await r.text()).slice(0, 40);
    for (const [i, n] of list.entries()) {
      const src = n.source || (n.title.split(' - ').pop());
      out.items.push({
        id: 'news_' + i, src: 'Portal berita', conn: 'Google News RSS', mod: 'artikel', h: src || 'Media', f: 0, e: 0,
        text: 'Judul: ' + n.title.replace(/ - [^-]+$/, ''), url: n.link, time: n.pubDate ? new Date(n.pubDate).toISOString() : null
      });
    }
    out.ok = true;
    if (!list.length) out.note = 'Tidak ada berita untuk kata kunci ini';
  } catch (e) { out.error = e.message; }
  return out;
}
