import { useState } from 'react';
import { api } from '../api.js';
import { confirmButton, confirmText, deletionState, taskLine } from '../projects/deletion.js';
export default function ProjectDeletion({
  project,
  tasks: initialTasks,
  onDone,
  onCancel
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await api.post(`/api/projects/${project.id}/unlink-tasks-and-delete`, {
        confirm: true,
        task_ids: tasks.map(t => t.id)
      });
      onDone();
    } catch (err) {
      const state = deletionState(err);
      if (state?.kind === 'changed' || state?.kind === 'confirm') {
        setTasks(state.tasks);
        setNotice('Las tareas del proyecto han cambiado mientras tanto. No se ha cambiado nada: revisa la lista y confirma de nuevo.');
      } else {
        setNotice(state?.kind === 'blocked' ? state.message : err.message);
      }
    } finally {
      setBusy(false);
    }
  };
  return <div className="card form" role="alertdialog" aria-labelledby="project-deletion-title">
      <h2 id="project-deletion-title">Eliminar el proyecto «{project.name}»</h2>
      <p>{tasks.length === 1 ? 'El proyecto tiene 1 tarea.' : `El proyecto tiene ${tasks.length} tareas.`} {confirmText(tasks.length)} Ninguna tarea se elimina.</p>
      <ul>
        {tasks.map(t => <li key={t.id}>{taskLine(t)}</li>)}
      </ul>
      {notice && <p className="error" role="alert">{notice}</p>}
      <div className="actions">
        <button type="button" className="danger" disabled={busy || !tasks.length} onClick={confirm}>{confirmButton(tasks.length)}</button>
        <button type="button" onClick={onCancel} disabled={busy}>Cancelar</button>
      </div>
    </div>;
}
