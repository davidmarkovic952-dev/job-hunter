import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fmtDate, scoreClass, type Job } from './api';
import { useUi } from './App';

type Hunt = { running: boolean; stage?: string; found: number; added: number; log: string[] };

function JobDetail({ id }: { id: string }) {
  const [j, setJ] = useState<Job | null>(null);
  useEffect(() => { api<Job>(`/api/jobs/${id}`).then(setJ); }, [id]);
  if (!j) return <p className="muted">Učitavam…</p>;
  return (
    <>
      <h2>{j.title}</h2>
      <p className="muted">{j.company} · {j.location} · <a href={j.url} target="_blank" rel="noreferrer">otvori oglas ↗</a></p>
      {j.ai && <p>🤖 <b>{j.ai.score}/100</b> — {j.ai.reason}</p>}
      <div className="desc-text">{j.description || j.snippet || 'Opis još nije preuzet — klikni „AI oceni" ili „Napravi CV" i preuzeće se.'}</div>
    </>
  );
}

function JobCard({ j, onChange }: { j: Job; onChange: () => void }) {
  const ui = useUi();
  const [busy, setBusy] = useState(false);
  const s = j.score ?? 0, ai = j.ai;
  const src = ui.state.sources.find(x => x.id === j.source)?.name || j.source;
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { ui.toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const setStatus = (status: string) => act(async () => { await api(`/api/jobs/${j.id}`, { method: 'PATCH', body: { status } }); ui.reload(); });

  return (
    <div className={`job st-${j.status}`}>
      <div className={`score ${scoreClass(s)}`} title={ai ? 'AI ocena' : 'Ocena po ključnim rečima'}>{s}<small>{ai ? 'AI' : 'kw'}</small></div>
      <div>
        <h4><a href={j.url} target="_blank" rel="noreferrer">{j.title}</a></h4>
        <div className="meta">
          {j.company && <span>🏢 {j.company}</span>}
          {j.location && <span>📍 {j.location}</span>}
          {j.remote && <span className="tag">remote</span>}
          {j.salary && <span>💶 {j.salary}</span>}
          <span>{src}</span>
          {j.datePosted && <span>🗓 {fmtDate(j.datePosted)}</span>}
          {j.status !== 'novo' && <span className="tag st">{j.status}</span>}
          {ai?.level && <span className="tag st">{ai.level}</span>}
        </div>
        {ai?.reason
          ? <div className="reason">🤖 {ai.reason} {(ai.flags || []).map(f => <span key={f} className="tag flag">{f}</span>)}</div>
          : <div className="snippet">{j.snippet}</div>}
      </div>
      <div className="actions">
        <button className="primary small" onClick={() => ui.makeCv({ jobId: j.id })}>Napravi CV</button>
        <button className="small" onClick={() => ui.modal(<JobDetail id={j.id} />)}>Opis</button>
        {!ai && <button className="small" disabled={busy} onClick={() => act(() => api(`/api/jobs/${j.id}/score`, { method: 'POST' }))}>{busy ? '…' : 'AI oceni'}</button>}
        {j.status !== 'sačuvano' && <button className="small" onClick={() => setStatus('sačuvano')}>★ Sačuvaj</button>}
        {j.status !== 'poslato' && <button className="small" onClick={() => setStatus('poslato')}>✓ Poslao sam</button>}
        {j.status !== 'odbačeno'
          ? <button className="small ghost" onClick={() => setStatus('odbačeno')}>✕ Odbaci</button>
          : <button className="small ghost" onClick={() => setStatus('novo')}>↺ Vrati</button>}
      </div>
    </div>
  );
}

export function Jobs() {
  const ui = useUi();
  const [f, setF] = useState({ q: '', status: '', source: '', minScore: 40, remote: false, sort: 'score' });
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [showHunt, setShowHunt] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ q: f.q, status: f.status, source: f.source, minScore: String(f.minScore), remote: f.remote ? '1' : '', sort: f.sort });
    try { setJobs(await api<Job[]>(`/api/jobs?${p}`)); } catch (e) { ui.toast((e as Error).message, true); }
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  // praćenje skupljanja oglasa
  const poll = useCallback(async () => {
    const st = await api<Hunt>('/api/hunt/status');
    setHunt(st);
    return st.running;
  }, []);
  useEffect(() => { poll().then(r => r && setShowHunt(true)); }, [poll]);
  useEffect(() => {
    if (!hunt?.running) return;
    const t = setTimeout(async () => { const running = await poll(); load(); if (!running) ui.reload(); }, 1500);
    return () => clearTimeout(t);
  }, [hunt, poll, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [hunt?.log.length]);

  const startHunt = async () => {
    if (!ui.state.profile?.name) ui.toast('Savet: prvo uvezi CV u „Moj profil" — ocene će biti mnogo tačnije.');
    try { await api('/api/hunt', { method: 'POST' }); setShowHunt(true); await poll(); } catch (e) { ui.toast((e as Error).message, true); }
  };
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(p => ({ ...p, [k]: v }));

  return (
    <section>
      <div className="head"><h1>Oglasi</h1><button className="primary" disabled={!!hunt?.running} onClick={startHunt}>Skupi nove oglase</button></div>
      {showHunt && hunt && (
        <div className="hunt-box">
          <div className="hunt-top">
            <span className={`spinner ${hunt.running ? '' : 'done'}`} /><b>{hunt.running ? hunt.stage || 'Skupljam…' : 'Gotovo'}</b>
            <span className="muted">{hunt.found} pregledano · {hunt.added} novih</span>
            <button className="ghost small" onClick={() => setShowHunt(false)}>Sakrij</button>
          </div>
          <pre id="hunt-log" ref={logRef}>{hunt.log.join('\n')}</pre>
        </div>
      )}
      <div className="filters">
        <input id="f-q" placeholder="Pretraga (naziv, firma, grad)…" value={f.q} onChange={e => set('q', e.target.value)} />
        <select value={f.status} onChange={e => set('status', e.target.value)}>
          <option value="">Svi statusi</option>
          {['novo', 'sačuvano', 'poslato', 'razgovor', 'odbačeno'].map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <select value={f.source} onChange={e => set('source', e.target.value)}>
          <option value="">Svi izvori</option>
          {ui.state.sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="inline">Min. ocena <input type="range" min={0} max={90} step={5} value={f.minScore} onChange={e => set('minScore', +e.target.value)} /><span>{f.minScore}</span></label>
        <label className="inline"><input type="checkbox" checked={f.remote} onChange={e => set('remote', e.target.checked)} /> Samo remote</label>
        <select value={f.sort} onChange={e => set('sort', e.target.value)}><option value="score">Najbolji prvo</option><option value="date">Najnoviji prvo</option></select>
      </div>
      <div className="list">
        {jobs === null ? <div className="empty">Učitavam…</div> : jobs.length
          ? jobs.map(j => <JobCard key={j.id} j={j} onChange={load} />)
          : <div className="empty">Nema oglasa za ove filtere.<br />Klikni <b>„Skupi nove oglase"</b> ili smanji minimalnu ocenu.</div>}
      </div>
    </section>
  );
}

export function Applied() {
  const ui = useUi();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      api<Job[]>('/api/jobs?status=poslato&minScore=0&sort=date'),
      api<Job[]>('/api/jobs?status=razgovor&minScore=0&sort=date')
    ]);
    setJobs([...b, ...a]);
  }, []);
  useEffect(() => { load(); }, [load]);
  const patch = async (id: string, body: object, msg?: string) => {
    try { await api(`/api/jobs/${id}`, { method: 'PATCH', body }); if (msg) ui.toast(msg); else { load(); ui.reload(); } }
    catch (e) { ui.toast((e as Error).message, true); }
  };

  return (
    <section>
      <div className="head"><h1>Prijave</h1></div>
      <p className="muted">Oglasi označeni kao „Poslato" ili „Razgovor". Upiši beleške (kome si pisao, kad da se javiš ponovo).</p>
      <div className="list">
        {jobs === null ? null : jobs.length ? jobs.map(j => (
          <div className="job" key={j.id}>
            <div className={`score ${j.status === 'razgovor' ? 's-good' : 's-mid'}`} style={{ fontSize: 20 }}>{j.status === 'razgovor' ? '🗣' : '📬'}</div>
            <div>
              <h4><a href={j.url} target="_blank" rel="noreferrer">{j.title}</a></h4>
              <div className="meta"><span>🏢 {j.company}</span><span>poslato: {fmtDate(j.appliedAt)}</span><span className="tag st">{j.status}</span></div>
              <textarea className="note" rows={2} placeholder="Beleška…" defaultValue={j.note || ''} style={{ marginTop: 6 }}
                onBlur={e => e.target.value !== (j.note || '') && patch(j.id, { note: e.target.value }, 'Beleška sačuvana')} />
            </div>
            <div className="actions">
              {j.status !== 'razgovor' && <button className="small primary" onClick={() => patch(j.id, { status: 'razgovor' })}>Pozvali me!</button>}
              <button className="small" onClick={() => patch(j.id, { status: 'odbačeno' })}>Odbijen</button>
            </div>
          </div>
        )) : <div className="empty">Još nema označenih prijava. Na oglasu klikni „✓ Poslao sam".</div>}
      </div>
    </section>
  );
}
