import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDate, formatMinutes, formatMoney } from '../format.js';
export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api.get('/api/dashboard').then(setData).catch(err => setError(err.message));
  }, []);
  if (error) return <p className="error" role="alert">No se pudo cargar el panel: {error}</p>;
  if (!data) return <p>Cargando…</p>;
  const {
    month
  } = data;
  return <section>
      <header className="page-header"><h1>Panel</h1></header>
      <div className="stats">
        <div className="card stat"><span>Oportunidades abiertas</span><strong>{data.openOpportunities}</strong></div>
        <div className="card stat"><span>Proyectos activos</span><strong>{data.activeProjects}</strong></div>
        <div className="card stat"><span>Tareas pendientes</span><strong>{data.openTasks}</strong></div>
        <div className="card stat"><span>Horas este mes</span><strong>{formatMinutes(month.minutes)}</strong></div>
        <div className="card stat"><span>Facturable este mes</span><strong>{formatMoney(month.billableAmount)}</strong></div>
      </div>

      
      <div className="card notice-board">
        <h2>Próximas acciones</h2>
        {data.upcomingActions.length === 0 ? <p className="empty">Nada pendiente.</p> : <ul className="plain notice-list">
            {data.upcomingActions.map(o => <li key={o.id}>
                <strong>{formatDate(o.next_action_date)}</strong> · {o.next_action} — {o.title}
                {o.company ? ` (${o.company})` : ''}
              </li>)}
          </ul>}
      </div>

      <div className="card table-card">
        <h2>Horas por proyecto ({formatDate(month.from)} – {formatDate(month.to)})</h2>
        {month.byProject.length === 0 ? <p className="empty">Sin horas registradas este mes.</p> : <table>
            <thead><tr><th>Proyecto</th><th>Total</th><th>Facturable</th><th>Sin facturar</th><th>Importe</th></tr></thead>
            <tbody>
              {month.byProject.map(p => <tr key={p.project_id}>
                  <td>{p.project_name}</td>
                  <td>{formatMinutes(p.minutes)}</td>
                  <td>{formatMinutes(p.billable_minutes)}</td>
                  <td>{formatMinutes(p.uninvoiced_minutes)}</td>
                  <td>{p.billable_amount != null ? formatMoney(p.billable_amount, p.currency || 'EUR') : '—'}</td>
                </tr>)}
            </tbody>
          </table>}
      </div>
    </section>;
}
