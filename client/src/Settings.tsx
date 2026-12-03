import { useState } from 'react';
import { api, csv } from './api';
import { useUi } from './App';

const AI_KEYS = ['geminiKey', 'geminiModel', 'groqKey', 'groqModel', 'ollamaUrl', 'ollamaModel', 'anthropicKey'] as const;
const LIST_KEYS = ['keywords', 'locations', 'exclude', 'mustHaveAny'] as const;
const NUM_KEYS = ['maxAgeDays', 'maxPerSource', 'aiScoreTop'] as const;

type Form = Record<string, string> & { remoteOnly: boolean | string; sources: Record<string, boolean> | string };

function toForm(s: any): Form {
  const f: Record<string, unknown> = {};
  for (const k of AI_KEYS) f[k] = s.ai[k] || '';
  f.order = (s.ai.order || []).join(', ');
  for (const k of LIST_KEYS) f[k] = (s.search[k] || []).join(', ');
  for (const k of NUM_KEYS) f[k] = String(s.search[k] ?? '');
  f.remoteOnly = !!s.search.remoteOnly;
  f.sources = { ...s.search.sources };
  return f as Form;
}
function fromForm(f: Form) {
  const ai: Record<string, unknown> = {};
  for (const k of AI_KEYS) ai[k] = String(f[k] || '').trim();
  ai.order = csv(String(f.order || ''));
  const search: Record<string, unknown> = { sources: f.sources, remoteOnly: f.remoteOnly };
  for (const k of LIST_KEYS) search[k] = csv(String(f[k] || ''));
  for (const k of NUM_KEYS) search[k] = +f[k] || 0;
  return { ai, search };
}

export function Settings() {
  const ui = useUi();
  const [f, setF] = useState<Form>(() => toForm(ui.state.settings));
  const [testing, setTesting] = useState('');
  const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }) as Form);
  const sources = f.sources as Record<string, boolean>;

  const persist = async () => { const s = await api('/api/settings', { method: 'PUT', body: fromForm(f) }); await ui.reload(); setF(toForm(s)); };
  const save = async () => { try { await persist(); ui.toast('Sačuvano ✓'); } catch (e) { ui.toast((e as Error).message, true); } };
  const test = async (name: string) => {
    setTesting(name);
    try { await persist(); await api(`/api/ai/test/${name}`, { method: 'POST' }); ui.toast(`${name}: radi ✓`); }
    catch (e) { ui.toast(`${name}: ${(e as Error).message}`, true); } finally { setTesting(''); }
  };

  const input = (k: string, label: string, placeholder?: string, testName?: string) => (
    <div><label>{label}</label>
      {testName
        ? <div className="with-btn"><input value={String(f[k] ?? '')} placeholder={placeholder} onChange={e => set(k, e.target.value)} />
            <button disabled={testing === testName} onClick={() => test(testName)}>{testing === testName ? '…' : 'Test'}</button></div>
        : <input value={String(f[k] ?? '')} placeholder={placeholder} onChange={e => set(k, e.target.value)} />}
    </div>
  );
  const area = (k: string, label: string, rows: number) =>
    <div><label>{label}</label><textarea rows={rows} value={String(f[k] ?? '')} onChange={e => set(k, e.target.value)} /></div>;

  return (
    <section>
      <div className="head"><h1>Podešavanja</h1><button className="primary" onClick={save}>Sačuvaj</button></div>
      <div className="card">
        <h3>AI (besplatno)</h3>
        <p className="muted">Preporuka: <b>Google Gemini</b> — besplatan ključ za 1 minut na <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>.
          Rezerva: <b>Groq</b> (<a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a>, besplatno) ili <b>Ollama</b> lokalno na Macu (bez interneta, sporije).</p>
        <div className="grid2">
          {input('geminiKey', 'Gemini API ključ', 'AIza…', 'gemini')}{input('geminiModel', 'Gemini model')}
          {input('groqKey', 'Groq API ključ', 'gsk_…', 'groq')}{input('groqModel', 'Groq model')}
          {input('ollamaUrl', 'Ollama adresa', undefined, 'ollama')}{input('ollamaModel', 'Ollama model')}
          {input('anthropicKey', 'Claude API ključ (opciono, plaća se)', 'sk-ant-…', 'anthropic')}{input('order', 'Redosled (zarezom)')}
        </div>
      </div>
      <div className="card">
        <h3>Šta tražim</h3>
        <div className="grid2">
          {area('keywords', 'Ključne reči (zarezom) — po ovome se pretražuje', 3)}
          {area('locations', 'Lokacije (zarezom) — za LinkedIn; „Remote" = rad od kuće', 3)}
          {area('exclude', 'Izbaci oglase čiji naslov sadrži', 2)}
          {area('mustHaveAny', 'Oglas MORA da sadrži bar jedno od (prazno = svejedno)', 2)}
        </div>
        <div className="grid4">
          <label className="inline"><input type="checkbox" checked={!!f.remoteOnly} onChange={e => set('remoteOnly', e.target.checked)} /> Samo remote</label>
          <div><label>Najstariji oglas (dana)</label><input type="number" value={String(f.maxAgeDays)} onChange={e => set('maxAgeDays', e.target.value)} /></div>
          <div><label>Max po izvoru</label><input type="number" value={String(f.maxPerSource)} onChange={e => set('maxPerSource', e.target.value)} /></div>
          <div><label>AI ocena za top N novih</label><input type="number" value={String(f.aiScoreTop)} onChange={e => set('aiScoreTop', e.target.value)} /></div>
        </div>
        <label>Izvori</label>
        <div className="checks">
          {ui.state.sources.map(src => (
            <label key={src.id}><input type="checkbox" checked={!!sources[src.id]} onChange={e => set('sources', { ...sources, [src.id]: e.target.checked })} /> {src.name} <span className="muted">{src.region}</span></label>
          ))}
        </div>
      </div>
    </section>
  );
}
