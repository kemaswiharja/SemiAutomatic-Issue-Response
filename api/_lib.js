// Shared helpers for the Vercel functions. Files starting with "_" are not exposed as routes.
import crypto from 'node:crypto';

export const ISSUES = [
  { id: 'I1', name: 'Panas, hujan dan kenyamanan', tags: ['kenyamanan', 'cuaca', 'keselamatan', 'lokasi'], kw: ['panas', 'gerah', 'hujan', 'bocor', ' ac ', 'pengap', 'kipas', 'keringat', 'sumpek'] },
  { id: 'I2', name: 'Biaya wisuda vs fasilitas', tags: ['biaya', 'transparansi', 'komunikasi', 'citra'], kw: ['biaya', 'bayar', 'mahal', 'uang', 'duit', 'fasilitas', 'ukt'] },
  { id: 'I3', name: 'Kuota pendamping dan orang tua', tags: ['kapasitas', 'pendamping', 'lokasi', 'aduan'], kw: ['orang tua', 'ortu', 'pendamping', 'keluarga', 'kuota', 'di luar', 'antre', 'nunggu'] },
  { id: 'I4', name: 'Keselamatan struktur tenda', tags: ['keselamatan', 'cuaca', 'kapasitas'], kw: ['roboh', 'angin', 'aman', 'struktur', 'bahaya', 'tiang', 'ambruk'] },
  { id: 'I5', name: 'Citra dan komunikasi kampus', tags: ['citra', 'komunikasi', 'lokasi', 'aduan'], kw: ['malu', 'citra', 'gengsi', 'hajatan', 'kondangan', 'penjelasan', 'klarifikasi', 'kampus'] }
];

const NEG = ['kecewa', 'mahal', 'panas', 'gerah', 'bocor', 'malu', 'parah', 'buruk', 'kesal', 'kasihan', 'bahaya', 'telat', 'tidak layak', 'nggak layak', 'pengap', 'sumpek', 'roboh', 'ambruk', 'keluh', 'protes', 'polemik', 'kritik', 'disorot'];
const POS = ['bangga', 'bagus', 'rapi', 'makasih', 'terima kasih', 'keren', 'senang', 'lancar', 'mantap', 'nyaman', 'alhamdulillah', 'sukses', 'meriah'];

// Simple Bahasa Indonesia lexicon classifier. Stand-in for IndoBERT models in the full system.
export function classify(text) {
  const low = ' ' + String(text || '').toLowerCase() + ' ';
  const scored = ISSUES.map(i => ({ id: i.id, n: i.kw.filter(k => low.includes(k)).length })).sort((a, b) => b.n - a.n);
  const issue = scored[0].n ? scored[0].id : 'I5';
  const ng = NEG.filter(k => low.includes(k)).length;
  const po = POS.filter(k => low.includes(k)).length;
  let s = (po - ng) / Math.max(1, po + ng) * Math.min(1, 0.5 + 0.2 * (po + ng));
  s = Math.max(-0.95, Math.min(0.95, s));
  const emotion = low.includes('malu') ? 'malu' : low.includes('kecewa') ? 'kecewa'
    : /(kasihan|bahaya|khawatir|takut)/.test(low) ? 'khawatir' : s > 0.2 ? 'senang' : s < -0.2 ? 'kesal' : 'netral';
  return {
    issue, sentiment: +s.toFixed(2), stance: s < -0.2 ? 'kontra' : s > 0.2 ? 'pro' : 'netral', emotion,
    confidence: +(scored[0].n ? Math.min(0.9, 0.55 + 0.1 * scored[0].n) : 0.4).toFixed(2)
  };
}

// Individual accounts are pseudonymised before they reach the dashboard (UU 27/2022 PDP).
export function pseudonym(name, platform) {
  if (!name) return 'Akun tanpa nama';
  const h = crypto.createHash('sha256').update(String(platform) + ':' + String(name).toLowerCase()).digest('hex').slice(0, 6);
  return 'Akun ' + platform + ' #' + h;
}

export function checkAccess(req, res) {
  const code = process.env.ACCESS_CODE;
  if (!code) return true;
  if (req.headers['x-access-code'] === code) return true;
  res.status(401).json({ error: 'Kode akses salah atau belum diisi.' });
  return false;
}

export async function fetchJSON(url, opts = {}, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    const text = await r.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    if (!r.ok) {
      const msg = typeof body === 'object' ? JSON.stringify(body).slice(0, 300) : String(body).slice(0, 300);
      throw new Error('HTTP ' + r.status + ': ' + msg);
    }
    return body;
  } finally { clearTimeout(t); }
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
