import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
const KIND_LABELS = {
  manual: 'Manual',
  'pre-restore': 'Antes de restaurar',
  cli: 'Línea de comandos',
  'pre-migration': 'Antes de actualizar',
  'pre-cloud': 'Antes de usar la Agenda en la nube',
  'pre-resync': 'Antes de resincronizar',
  'pre-rollback': 'Antes de volver a modo local',
  'pre-provisional': 'Antes de la recuperación provisional'
};
const CONFIRM_WORD = 'RESTAURAR';
function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
function formatDateTime(iso) {
  return new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'medium'
  }).format(new Date(iso));
}
export default function Backups() {
  const [backups, setBackups] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [typed, setTyped] = useState('');
  const load = useCallback(() => {
    api.get('/api/backups').then(setBackups).catch(err => setError(err.message));
  }, []);
  useEffect(load, [load]);
  const create = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const b = await api.post('/api/backups', {});
      setNotice(`Copia creada: ${b.name}`);
      load();
    } catch (err) {
      setError(`No se pudo crear la copia: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api.post(`/api/backups/${encodeURIComponent(pending.name)}/restore`, {
        confirm: pending.name
      });
      setNotice(`Datos restaurados desde ${r.restored}. Los datos anteriores se guardaron en ${r.preRestoreBackup}.`);
      setPending(null);
      setTyped('');
      load();
    } catch (err) {
      setError(`La restauración no se completó: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  return <section>
      <header className="page-header">
        <h1>Copias de seguridad</h1>
        <button type="button" className="primary" onClick={create} disabled={busy}>Crear copia ahora</button>
      </header>
      <p className="empty">
        Las copias se guardan en la carpeta local de copias (por defecto <code>data/backups</code>), nunca en Git.
        Antes de cada restauración se crea automáticamente una copia de los datos actuales.
      </p>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {pending && <div className="card confirm-card">
          <h2>Restaurar {formatDateTime(pending.createdAt)}</h2>
          <p>
            Todos los datos actuales se sustituirán por los de esta copia. Antes se guardará una copia de los datos
            actuales para poder volver atrás. Escribe <strong>{CONFIRM_WORD}</strong> para confirmar.
          </p>
          <input type="text" value={typed} onChange={e => setTyped(e.target.value)} aria-label="Confirmación" autoFocus />
          <div className="actions">
            <button type="button" className="primary" onClick={restore} disabled={busy || typed.trim() !== CONFIRM_WORD}>
              {busy ? 'Restaurando…' : 'Restaurar'}
            </button>
            <button type="button" onClick={() => {
          setPending(null);
          setTyped('');
        }} disabled={busy}>Cancelar</button>
          </div>
        </div>}

      <div className="card table-wrap">
        {!backups ? <p className="empty">Cargando…</p> : backups.length === 0 ? <p className="empty">Todavía no hay copias.</p> : <table>
            <thead>
              <tr><th>Fecha</th><th>Tipo</th><th>Tamaño</th><th>Archivo</th><th /></tr>
            </thead>
            <tbody>
              {backups.map(b => <tr key={b.name}>
                  <td>{formatDateTime(b.createdAt)}</td>
                  <td>{KIND_LABELS[b.kind] ?? b.kind}</td>
                  <td>{formatSize(b.size)}</td>
                  <td><code>{b.name}</code></td>
                  <td className="row-actions">
                    <button type="button" className="danger" disabled={busy} onClick={() => {
                setPending(b);
                setTyped('');
                setNotice(null);
              }}>
                      Restaurar
                    </button>
                  </td>
                </tr>)}
            </tbody>
          </table>}
      </div>
    </section>;
}
