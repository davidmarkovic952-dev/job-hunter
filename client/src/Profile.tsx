import { useState } from 'react';
import { api } from './api';
import { useUi } from './App';

type FieldType = 'lines' | 'csv' | 'text' | undefined;
const BASIC: [string, string][] = [['name', 'Ime i prezime'], ['title', 'Titula (npr. Junior Full-Stack Developer)'], ['email', 'Email'], ['phone', 'Telefon'], ['location', 'Lokacija'], ['birthDate', 'Datum rođenja (opciono)']];
const REPEATS: Record<string, { label: string; fields: [string, string, FieldType?][] }> = {
  experience: { label: 'Radno iskustvo', fields: [['role', 'Pozicija'], ['company', 'Firma'], ['location', 'Lokacija'], ['start', 'Od'], ['end', 'Do'], ['bullets', 'Šta si radio (svaki red = jedna stavka)', 'lines']] },
  projects: { label: 'Projekti', fields: [['name', 'Naziv'], ['url', 'Link'], ['description', 'Opis', 'text'], ['tech', 'Tehnologije (zarezom)', 'csv']] },
  education: { label: 'Obrazovanje', fields: [['degree', 'Smer / zvanje'], ['school', 'Škola'], ['start', 'Od'], ['end', 'Do'], ['details', 'Detalji', 'text']] },
  skills: { label: 'Veštine (po grupama)', fields: [['group', 'Grupa (npr. Frontend)'], ['items', 'Veštine (zarezom)', 'csv']] },
  languages: { label: 'Jezici', fields: [['name', 'Jezik'], ['level', 'Nivo']] },
  links: { label: 'Linkovi', fields: [['label', 'Naziv (GitHub, LinkedIn, Portfolio)'], ['url', 'URL']] }
};
const EMPTY = { links: [], skills: [], experience: [], projects: [], education: [], languages: [], certifications: [] };

/* Liste se u formi uređuju kao tekst ("lines" = red po stavci, "csv" = zarezom), a u profil se vraćaju kao nizovi. */
const toText = (v: unknown, t: FieldType) => t === 'lines' ? ((v as string[]) || []).join('\n') : t === 'csv' ? ((v as string[]) || []).join(', ') : String(v ?? '');
const fromText = (s: string, t: FieldType) => t === 'lines' ? s.split('\n').map(x => x.replace(/^[•\-–]\s*/, '').trim()).filter(Boolean)
  : t === 'csv' ? s.split(',').map(x => x.trim()).filter(Boolean) : s;

type Draft = Record<string, any>;
function toDraft(p: Draft): Draft {
  const d: Draft = { ...EMPTY, ...structuredClone(p) };
  d.certifications = (d.certifications || []).join(', ');
  for (const [k, def] of Object.entries(REPEATS)) d[k] = (d[k] || []).map((it: Draft) => Object.fromEntries(def.fields.map(([f, , t]) => [f, toText(it[f], t)])));
  return d;
}
function fromDraft(d: Draft): Draft {
  const p: Draft = { ...d, certifications: fromText(d.certifications || '', 'csv') };
  for (const [k, def] of Object.entries(REPEATS)) p[k] = (d[k] || []).map((it: Draft) => Object.fromEntries(def.fields.map(([f, , t]) => [f, fromText(it[f] || '', t)])));
  return p;
}

export function Profile() {
  const ui = useUi();
  const [d, setD] = useState<Draft>(() => toDraft(ui.state.profile || EMPTY));
  const [importFile, setImportFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: string) => setD(p => ({ ...p, [k]: v }));
  const setItem = (k: string, i: number, f: string, v: string) => setD(p => ({ ...p, [k]: p[k].map((it: Draft, j: number) => (j === i ? { ...it, [f]: v } : it)) }));
  const add = (k: string) => setD(p => ({ ...p, [k]: [...(p[k] || []), Object.fromEntries(REPEATS[k].fields.map(([f]) => [f, '']))] }));
  const remove = (k: string, i: number) => setD(p => ({ ...p, [k]: p[k].filter((_: unknown, j: number) => j !== i) }));

  const save = async (override?: Draft) => {
    try {
      const saved = await api('/api/profile', { method: 'PUT', body: fromDraft(override || d) });
      await ui.reload(); setD(toDraft(saved)); ui.toast('Profil sačuvan ✓');
    } catch (e) { ui.toast((e as Error).message, true); }
  };
  const refreshFromServer = async () => { const s = await api('/api/state'); await ui.reload(); setD(toDraft(s.profile || EMPTY)); };

  const importCv = async () => {
    if (!importFile) return ui.toast('Izaberi PDF ili DOCX fajl', true);
    if (ui.state.profile?.name && !confirm('Ovo će zameniti trenutni profil podacima iz fajla. Nastaviti?')) return;
    const fd = new FormData(); fd.append('file', importFile);
    setBusy(true);
    try { await api('/api/profile/import', { method: 'POST', body: fd }); await refreshFromServer(); ui.toast('CV uvezen — proveri i dopuni podatke, pa Sačuvaj.'); }
    catch (e) { ui.toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const uploadPhoto = async () => {
    if (!photoFile) return;
    const fd = new FormData(); fd.append('file', photoFile);
    await api('/api/profile/photo', { method: 'POST', body: fd });
    const s = await api('/api/state'); await ui.reload(); setD(p => ({ ...p, photo: s.profile?.photo })); ui.toast('Slika postavljena');
  };

  return (
    <section>
      <div className="head"><h1>Moj profil</h1><button className="primary" onClick={() => save()}>Sačuvaj profil</button></div>
      <div className="card import">
        <div><b>Uvezi postojeći CV</b>
          <p className="muted">PDF ili DOCX — AI ga pretvori u profil, a ti posle samo doteraš. Ovo je osnova iz koje se pravi svaki prilagođeni CV, pa unesi SVE što si radio.</p></div>
        <input type="file" accept=".pdf,.docx,.txt,.md" onChange={e => setImportFile(e.target.files?.[0] || null)} />
        <button disabled={busy} onClick={importCv}>{busy ? 'AI čita CV…' : 'Uvezi'}</button>
      </div>

      <div className="card">
        <h3>Osnovno</h3>
        <div className="grid2">{BASIC.map(([k, l]) => <div key={k}><label>{l}</label><input value={d[k] || ''} onChange={e => set(k, e.target.value)} /></div>)}</div>
        <label>Profesionalni sažetak (osnova — AI ga prilagođava svakom oglasu)</label>
        <textarea rows={4} value={d.summary || ''} onChange={e => set('summary', e.target.value)} />
        <label>Šta tražim (AI koristi pri ocenjivanju oglasa)</label>
        <textarea rows={2} value={d.preferences || ''} onChange={e => set('preferences', e.target.value)}
          placeholder="npr. Studentski posao u Ljubljani ili remote, IT/web/AI, 40h nedeljno, ne tražim senior pozicije" />
        <div className="grid2">
          <div><label>Sertifikati (zarezom)</label><input value={d.certifications || ''} onChange={e => set('certifications', e.target.value)} /></div>
          <div><label>Interesovanja</label><input value={d.interests || ''} onChange={e => set('interests', e.target.value)} /></div>
        </div>
        <label>Fotografija (opciono — u Sloveniji je česta)</label>
        <div className="with-btn">
          {d.photo && <img src={d.photo} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} />}
          <input type="file" accept="image/*" onChange={e => setPhotoFile(e.target.files?.[0] || null)} />
          <button onClick={uploadPhoto}>Postavi</button>
          {d.photo && <button className="danger" onClick={() => { const n = { ...d, photo: '' }; setD(n); save(n); }}>Ukloni</button>}
        </div>
      </div>

      {Object.entries(REPEATS).map(([key, def]) => (
        <div className="card" key={key}>
          <div className="section-title"><h3>{def.label}</h3><button className="small" onClick={() => add(key)}>+ Dodaj</button></div>
          {(d[key] || []).map((item: Draft, i: number) => (
            <div className="repeat" key={i}>
              <button className="small ghost rm" onClick={() => remove(key, i)}>✕</button>
              <div className="grid2">
                {def.fields.map(([f, l, t]) => {
                  const wide = t === 'lines' || t === 'text';
                  return (
                    <div key={f} style={wide ? { gridColumn: '1/-1' } : undefined}>
                      <label>{l}</label>
                      {wide
                        ? <textarea rows={t === 'lines' ? 4 : 2} value={item[f] || ''} onChange={e => setItem(key, i, f, e.target.value)} />
                        : <input value={item[f] || ''} onChange={e => setItem(key, i, f, e.target.value)} />}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
