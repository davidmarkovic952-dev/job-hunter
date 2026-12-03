import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type AppState, type CvEntry } from './api';
import { Applied, Jobs } from './Jobs';
import { CvList, NewCv, type CvRequest } from './Cv';
import { Profile } from './Profile';
import { Settings } from './Settings';

type Tab = 'jobs' | 'newcv' | 'cvs' | 'applied' | 'profile' | 'settings';
type Ui = {
  state: AppState; reload: () => Promise<void>;
  toast: (msg: string, err?: boolean) => void; modal: (content: ReactNode) => void;
  go: (tab: Tab) => void; makeCv: (req: CvRequest) => void; openCv: (entry: CvEntry) => void;
};
const UiContext = createContext<Ui>(null as unknown as Ui);
export const useUi = () => useContext(UiContext);

const TABS: [Tab, string][] = [['jobs', '🔎 Oglasi'], ['newcv', '✨ CV za oglas'], ['cvs', '📄 Moji CV-ovi'], ['applied', '📬 Prijave'], ['profile', '👤 Moj profil'], ['settings', '⚙️ Podešavanja']];

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>('jobs');
  const [toastMsg, setToastMsg] = useState<{ msg: string; err: boolean } | null>(null);
  const [modalContent, setModalContent] = useState<ReactNode>(null);
  const [cvReq, setCvReq] = useState<CvRequest | null>(null);
  const [cvEntry, setCvEntry] = useState<CvEntry | null>(null);

  const reload = useCallback(async () => setState(await api<AppState>('/api/state')), []);
  useEffect(() => {
    api<AppState>('/api/state').then(s => {
      setState(s);
      if (!s.aiReady.length) setTab('settings'); else if (!s.profile?.name) setTab('profile');
    }).catch(e => setToastMsg({ msg: e.message, err: true }));
  }, []);
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), toastMsg.err ? 9000 : 3500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  if (!state) return <main><div className="empty">Učitavam…</div>{toastMsg && <div className="toast err">{toastMsg.msg}</div>}</main>;

  const ui: Ui = {
    state, reload,
    toast: (msg, err = false) => setToastMsg({ msg, err }),
    modal: setModalContent,
    go: setTab,
    makeCv: req => { setCvEntry(null); setCvReq({ ...req, nonce: Date.now() }); setTab('newcv'); },
    openCv: entry => { setCvReq(null); setCvEntry(entry); setTab('newcv'); }
  };

  return (
    <UiContext.Provider value={ui}>
      <aside className="sidebar">
        <div className="brand"><span className="logo">◎</span> Job Hunter</div>
        <nav>
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {label}{k === 'jobs' && <span className="pill">{state.counts.novo || ''}</span>}
            </button>
          ))}
        </nav>
        <div className="ai-status">
          {state.aiReady.length
            ? <>AI: <b style={{ color: '#86efac' }}>{state.aiReady.join(' → ')}</b></>
            : <><b style={{ color: '#fca5a5' }}>AI nije podešen</b><br />Dodaj besplatan Gemini ključ u Podešavanjima.</>}
          {!state.profile?.name && <><br /><br /><b style={{ color: '#fcd34d' }}>Profil je prazan</b><br />Uvezi CV u „Moj profil".</>}
        </div>
      </aside>

      <main>
        {tab === 'jobs' && <Jobs />}
        {tab === 'newcv' && <NewCv request={cvReq} entry={cvEntry} />}
        {tab === 'cvs' && <CvList />}
        {tab === 'applied' && <Applied />}
        {tab === 'profile' && <Profile />}
        {tab === 'settings' && <Settings />}
      </main>

      {modalContent && (
        <div className="modal" onClick={e => e.target === e.currentTarget && setModalContent(null)}>
          <div className="modal-body"><button className="close" onClick={() => setModalContent(null)}>×</button>{modalContent}</div>
        </div>
      )}
      {toastMsg && <div className={`toast ${toastMsg.err ? 'err' : ''}`}>{toastMsg.msg}</div>}
    </UiContext.Provider>
  );
}
