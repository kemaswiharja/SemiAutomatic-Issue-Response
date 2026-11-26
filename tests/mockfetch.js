// Fake responses for every external API, so tests and the dev server run without keys or network.
export function installMockFetch({ failBrand24List = false } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url); calls.push({ url, opts });
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.includes('api-data.brand24.com')) {
      if (opts.headers?.['X-Api-Key'] !== 'test-key') return json({ status: 'error', message: 'bad key' }, 401);
      if (url.includes('/daily-metrics')) return json({ status: 'success', message: { project_id: 1, days: [
        { date: '2026-11-20', mentions_count: 4, sentiment: { positive: .2, neutral: .5, negative: .3 } },
        { date: '2026-11-21', mentions_count: 6 }, { date: '2026-11-22', mentions_count: 5 }, { date: '2026-11-23', mentions_count: 7 },
        { date: '2026-11-24', mentions_count: 96 }, { date: '2026-11-25', mentions_count: 40 }] } });
      if (url.includes('/most-followers')) return json({ status: 'success', message: { authors: [{ name: 'portalkampus', url: 'https://x.com/p', followers_count: 120000, mentions_count: 4, reach: 50000 }] } });
      if (url.includes('/mentions/count')) return json({ status: 'success', message: { total: 42 } });
      if (url.includes('/mentions?')) {
        if (failBrand24List) return json({ status: 'error', message: 'Not found' }, 404);
        return json({ status: 'success', message: { mentions: [
          { id: 7, text: 'Wisuda di tenda panas sekali, kecewa', url: 'https://x.com/a/1', author: 'budi123', category: 'twitter', date: '2026-11-24T03:00:00Z', sentiment: 'negative', likes: 30 },
          { id: 8, title: 'Kampus jelaskan alasan wisuda di tenda', url: 'https://news.example/a', host: 'news.example', category: 'news', date: '2026-11-25T03:00:00Z' }] } });
      }
    }
    if (url.includes('graph.facebook.com')) {
      if (url.includes('ig_hashtag_search')) return json({ data: [{ id: '178' }] });
      if (url.includes('/recent_media')) return json({ data: [{ id: 'm1', caption: 'Orang tua nunggu di luar tenda, kuota pendamping cuma 2 #wisudatelu', media_type: 'IMAGE', like_count: 10, comments_count: 3, permalink: 'https://instagram.com/p/x', timestamp: '2026-11-24T05:00:00+0000' }] });
    }
    if (url.includes('googleapis.com/youtube/v3/search')) return json({ items: [{ id: { videoId: 'v1' }, snippet: { title: 'Vlog wisuda di tenda', description: 'gerah tapi rapi', channelTitle: 'Kanal Kampus', publishedAt: '2026-11-24T06:00:00Z' } }] });
    if (url.includes('commentThreads')) return json({ items: [{ id: 'c1', snippet: { topLevelComment: { snippet: { authorDisplayName: 'Siti', textOriginal: 'Biaya mahal tapi di tenda', likeCount: 5, publishedAt: '2026-11-24T07:00:00Z' } } } }] });
    if (url.includes('news.google.com/rss')) return new Response(`<?xml version="1.0"?><rss><channel>
<item><title>Wisuda di Tenda Tuai Protes &amp; Kritik - Media Contoh</title><link>https://news.example/1</link><pubDate>Mon, 24 Nov 2026 08:00:00 GMT</pubDate><source url="https://news.example">Media Contoh</source></item>
<item><title><![CDATA[Kampus Beri Klarifikasi Soal Lokasi Wisuda - Portal Dua]]></title><link>https://news.example/2</link><pubDate>Tue, 25 Nov 2026 09:00:00 GMT</pubDate><source url="https://two.example">Portal Dua</source></item>
</channel></rss>`, { status: 200 });
    if (url.includes('/chat/completions')) {
      const body = JSON.parse(opts.body);
      const ctx = body.messages[1].content;
      const ids = [...ctx.matchAll(/^\[(K\d+)\]/gm)].map(m => m[1]);
      return json({ choices: [{ message: { content: JSON.stringify({ options: [
        { name: 'Akui dan perbaiki', strategy: 'akomodatif', channel: 'Instagram', draft: 'Kami mendengar keluhan.', why: 'Sesuai [' + ids[0] + '].', cites: [ids[0]], risk: 'Rendah' },
        { name: 'Jelaskan data', strategy: 'informatif', channel: 'Laman', draft: 'Berikut datanya.', why: 'Data di [' + ids[1] + '].', cites: [ids[1]], risk: 'Sedang' },
        { name: 'Opsi berhalusinasi', strategy: 'dialogis', channel: 'Audiensi', draft: 'Kita bertemu.', why: 'Menurut [K99].', cites: ['K99'], risk: 'Sedang' }] }) } }] });
    }
    return new Response('not mocked: ' + url, { status: 500 });
  };
  return calls;
}
