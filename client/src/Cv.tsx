import { useEffect, useRef, useState } from 'react';
import { api, fmtDate, type CvEntry } from './api';
import { useUi } from './App';

export type CvRequest = { jobId?: string; url?: string; text?: string; title?: string; company?: string; nonce?: number };

function CvResult({ initial }: { initial: CvEntry }) {
  const ui = useUi();
  const [entry, setEntry] = useState(initial);
  const [v, setV] = useState(initial.v ?? Date.now());
  const [title, setTitle] = useState(initial.cv.title || '');
  const [summary, setSummary] = useState(initial.cv.summary || '');
  const [json, setJson] = useState(() => JSON.stringify({ ...initial.cv, photo: undefined }, null, 2));
  const [lang, setLang] = useState(initial.lang);
  const [accent, setAccent] = useState(initial.accent || '#1f4e79');
  const [busy, setBusy] = useState(false);
  const pdf = `/cv-files/${encodeURIComponent(entry.file)}?v=${v}`;
  const color = (entry.matchScore ?? 0) >= 70 ? 'var(--good)' : (entry.matchScore ?? 0) >= 50 ? 'var(--mid)' : 'var(--bad)';

  // polja naslov/sažetak i napredni JSON ostaju usklađeni
  const syncJson = (k: 'title' | 'summary', val: string) => {
    try { const o = JSON.parse(json); o[k] = val; setJson(JSON.stringify(o, null, 2)); } catch { /* korisnik ručno menja JSON */ }
  };
  const rerender = async () => {
    let cv;
    try { cv = JSON.parse(json); } catch { return ui.toast('JSON nije ispravan', true); }
    cv.title = title; cv.summary = summary;
    setBusy(true);
    try {
      const upd = await api<CvEntry>(`/api/cvs/${entry.id}`, { method: 'PUT', body: { cv, lang, accent } });
      setEntry(upd); setV(upd.v ?? Date.now());
    } catch (e) { ui.toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const list = (label: string, items?: string[]) => items?.length
    ? <div className="card"><b>{label}</b><ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null;

  return (
    <div className="result">
      <div>
        <div className="card">
          <div className="muted">Poklapanje sa oglasom</div>
          <div className="big-score" style={{ color }}>{entry.matchScore ?? '–'}%</div>
          <div><b>{entry.job.title}</b> {entry.job.company && `· ${entry.job.company}`}</div>
          <div className="muted">Jezik: {entry.lang} · AI: {entry.provider}</div>
          <div className="row-actions">
            <a href={pdf} download={entry.file}><button className="primary">⬇ Preuzmi PDF</button></a>
            <button onClick={() => api(`/api/cvs/${entry.id}/reveal`, { method: 'POST' })}>Prikaži u Finderu</button>
          </div>
        </div>
        {list('✅ Pokrivaš', entry.covered)}
        {list('⚠️ Fali ti (ne piše se u CV)', entry.gaps)}
        {list('💡 Saveti', entry.tips)}
        <div className="card">
          <b>Doradi pre slanja</b>
          <label>Naslov (pozicija)</label>
          <input value={title} onChange={e => { setTitle(e.target.value); syncJson('title', e.target.value); }} />
          <label>Profil / sažetak</label>
          <textarea rows={6} value={summary} onChange={e => { setSummary(e.target.value); syncJson('summary', e.target.value); }} />
          <details><summary className="muted">Napredno: ceo CV kao JSON</summary>
            <textarea rows={14} style={{ fontFamily: 'monospace', fontSize: 11 }} value={json} onChange={e => setJson(e.target.value)} />
          </details>
          <div className="row-actions">
            <select style={{ width: 'auto' }} value={lang} onChange={e => setLang(e.target.value)}>{['sl', 'sr', 'en', 'de'].map(l => <option key={l}>{l}</option>)}</select>
            <input type="color" value={accent} onChange={e => setAccent(e.target.value)} style={{ width: 44, padding: 2 }} />
            <button className="primary" disabled={busy} onClick={rerender}>{busy ? 'Osvežavam…' : 'Osveži PDF'}</button>
          </div>
        </div>
      </div>
      <iframe src={pdf} title="CV" />
    </div>
  );
}

export function NewCv({ request, entry }: { request: CvRequest | null; entry: CvEntry | null }) {
  const ui = useUi();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [lang, setLang] = useState('auto');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CvEntry | null>(entry);
  const handled = useRef<number | undefined>(undefined);

  const make = async (body: CvRequest) => {
    setBusy(true); setError(''); setResult(null);
    try {
      const res = await api<CvEntry>('/api/cv', { method: 'POST', body: { ...body, lang } });
      setResult(res); ui.reload();
    } catch (e) {
      const m = (e as Error).message;
      setError(m);
      if (/nalepi|pročitam/i.test(m)) setPasteOpen(true);
    } finally { setBusy(false); }
  };

  // zahtev došao sa kartice oglasa ("Napravi CV")
  useEffect(() => {
    if (request?.jobId && handled.current !== request.nonce) { handled.current = request.nonce; make({ jobId: request.jobId }); }
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    if (!url.trim() && !text.trim()) return ui.toast('Unesi link oglasa ili nalepi tekst.', true);
    make({ url: url.trim(), text: text.trim(), title, company });
  };

  return (
    <section>
      <div className="head"><h1>CV prilagođen oglasu</h1></div>
      <div className="card">
        <label>Link oglasa</label>
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://… (MojeDelo, Študentski servis, Infostud, LinkedIn, bilo koji sajt)" />
        <details open={pasteOpen} onToggle={e => setPasteOpen((e.target as HTMLDetailsElement).open)}>
          <summary>…ili nalepi tekst oglasa (ako sajt traži prijavu)</summary>
          <div className="grid2"><input placeholder="Naziv pozicije" value={title} onChange={e => setTitle(e.target.value)} /><input placeholder="Firma" value={company} onChange={e => setCompany(e.target.value)} /></div>
          <textarea rows={8} placeholder="Nalepi ceo tekst oglasa ovde" value={text} onChange={e => setText(e.target.value)} />
        </details>
        <div className="row-actions">
          <label className="inline">Jezik CV-a
            <select value={lang} onChange={e => setLang(e.target.value)}>
              <option value="auto">Kao oglas (auto)</option><option value="sl">Slovenački</option><option value="sr">Srpski</option><option value="en">Engleski</option><option value="de">Nemački</option>
            </select>
          </label>
          <button className="primary" disabled={busy} onClick={submit}>{busy ? 'Pravim CV… (20–60 s)' : 'Napravi CV'}</button>
        </div>
      </div>
      {busy && <div className="card"><span className="spinner" style={{ display: 'inline-block' }} /> Čitam oglas i prilagođavam CV…</div>}
      {error && <div className="card" style={{ borderColor: '#fca5a5' }}>❌ {error}</div>}
      {result && <CvResult key={result.id + (result.v ?? '')} initial={result} />}
    </section>
  );
}

export function CvList() {
  const ui = useUi();
  const [cvs, setCvs] = useState<CvEntry[] | null>(null);
  const load = () => api<CvEntry[]>('/api/cvs').then(setCvs);
  useEffect(() => { load(); }, []);
  const remove = async (id: string) => { if (!confirm('Obrisati ovaj CV?')) return; await api(`/api/cvs/${id}`, { method: 'DELETE' }); load(); };
  const open = async (id: string) => ui.openCv(await api<CvEntry>(`/api/cvs/${id}`));

  return (
    <section>
      <div className="head"><h1>Moji CV-ovi</h1></div>
      <div className="list">
        {cvs === null ? null : cvs.length ? cvs.map(c => (
          <div className="cvrow" key={c.id}>
            <div><b>{c.job.title || 'Bez naziva'}</b> {c.job.company && `· ${c.job.company}`}
              <div className="meta"><span>{fmtDate(c.createdAt)}</span><span>jezik: {c.lang}</span><span>poklapanje: {c.matchScore ?? '–'}%</span>
                {c.job.url && <a href={c.job.url} target="_blank" rel="noreferrer">oglas ↗</a>}</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="small" onClick={() => open(c.id)}>Otvori / doradi</button>
              <a href={`/cv-files/${encodeURIComponent(c.file)}`} download><button className="small">⬇ PDF</button></a>
              <button className="small danger" onClick={() => remove(c.id)}>Obriši</button>
            </div>
          </div>
        )) : <div className="empty">Još nema napravljenih CV-ova.</div>}
      </div>
    </section>
  );
}
