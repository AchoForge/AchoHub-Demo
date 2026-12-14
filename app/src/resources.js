import { todayYmd } from './format.js';
import { STAGE_OPTIONS, effectiveStage } from './applications/labels.js';
const BILLING = [['hourly', 'Por hora'], ['daily', 'Por día'], ['fixed', 'Precio fijo']];
export const resources = {
  opportunities: {
    title: 'Oportunidades',
    singular: 'oportunidad',
    newLabel: 'Nueva oportunidad',
    endpoint: '/api/opportunities',
    patchChanged: true,
    fields: [{
      name: 'title',
      label: 'Título',
      type: 'text',
      required: true
    }, {
      name: 'company',
      label: 'Empresa / agencia',
      type: 'text'
    }, {
      name: 'client_id',
      label: 'Cliente',
      type: 'ref',
      ref: 'clients'
    }, {
      name: 'source',
      label: 'Fuente',
      type: 'text',
      placeholder: 'freelancermap, LinkedIn, Malt…'
    }, {
      name: 'url',
      label: 'Enlace',
      type: 'url'
    }, {
      name: 'stage',
      label: 'Etapa',
      type: 'select',
      default: 'saved',
      options: STAGE_OPTIONS,
      read: effectiveStage
    }, {
      name: 'platform_id',
      label: 'Plataforma',
      type: 'ref',
      ref: 'platforms'
    }, {
      name: 'project_id',
      label: 'Proyecto (si se acepta)',
      type: 'ref',
      ref: 'projects'
    }, {
      name: 'rate_type',
      label: 'Tipo de tarifa',
      type: 'select',
      options: BILLING
    }, {
      name: 'rate',
      label: 'Tarifa (€)',
      type: 'number'
    }, {
      name: 'location',
      label: 'Ubicación',
      type: 'text'
    }, {
      name: 'remote',
      label: 'Remoto',
      type: 'checkbox'
    }, {
      name: 'applied_at',
      label: 'Fecha candidatura',
      type: 'date'
    }, {
      name: 'next_action',
      label: 'Próxima acción',
      type: 'text'
    }, {
      name: 'next_action_date',
      label: 'Fecha próxima acción',
      type: 'date'
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea'
    }],
    columns: ['title', 'company', 'url', 'stage', 'rate', 'next_action', 'next_action_date'],
    filters: ['stage']
  },
  clients: {
    title: 'Clientes',
    singular: 'cliente',
    endpoint: '/api/clients',
    labelField: 'name',
    fields: [{
      name: 'name',
      label: 'Nombre',
      type: 'text',
      required: true
    }, {
      name: 'company',
      label: 'Empresa',
      type: 'text'
    }, {
      name: 'email',
      label: 'Email',
      type: 'text'
    }, {
      name: 'phone',
      label: 'Teléfono',
      type: 'text'
    }, {
      name: 'vat_id',
      label: 'USt-IdNr. / NIF',
      type: 'text'
    }, {
      name: 'address',
      label: 'Dirección',
      type: 'textarea'
    }, {
      name: 'country',
      label: 'País (ISO)',
      type: 'text',
      default: 'DE'
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea'
    }],
    columns: ['name', 'company', 'email', 'phone']
  },
  projects: {
    title: 'Proyectos',
    singular: 'proyecto',
    endpoint: '/api/projects',
    labelField: 'name',
    fields: [{
      name: 'name',
      label: 'Nombre',
      type: 'text',
      required: true
    }, {
      name: 'client_id',
      label: 'Cliente',
      type: 'ref',
      ref: 'clients'
    }, {
      name: 'status',
      label: 'Estado',
      type: 'select',
      default: 'active',
      options: [['planned', 'Planificado'], ['active', 'Activo'], ['paused', 'Pausado'], ['completed', 'Completado'], ['cancelled', 'Cancelado']]
    }, {
      name: 'billing_type',
      label: 'Facturación',
      type: 'select',
      options: BILLING,
      default: 'hourly'
    }, {
      name: 'rate',
      label: 'Tarifa (€)',
      type: 'number'
    }, {
      name: 'start_date',
      label: 'Inicio',
      type: 'date'
    }, {
      name: 'end_date',
      label: 'Fin',
      type: 'date'
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea'
    }],
    columns: ['name', 'client_id', 'status', 'billing_type', 'rate'],
    filters: ['status']
  },
  tasks: {
    title: 'Tareas',
    singular: 'tarea',
    newLabel: 'Nueva tarea',
    endpoint: '/api/tasks',
    patchChanged: true,
    labelField: 'title',
    refSearch: true,
    fields: [{
      name: 'title',
      label: 'Título',
      type: 'text',
      required: true
    }, {
      name: 'project_id',
      label: 'Proyecto',
      type: 'ref',
      ref: 'projects'
    }, {
      name: 'status',
      label: 'Estado',
      type: 'select',
      default: 'todo',
      options: [['todo', 'Pendiente'], ['in_progress', 'En curso'], ['done', 'Hecha']]
    }, {
      name: 'priority',
      label: 'Prioridad',
      type: 'select',
      default: 'normal',
      options: [['low', 'Baja'], ['normal', 'Normal'], ['high', 'Alta']]
    }, {
      name: 'due_date',
      label: 'Fecha límite',
      type: 'date'
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea'
    }],
    columns: ['title', 'project_id', 'status', 'priority', 'due_date'],
    filters: ['status']
  },
  platforms: {
    title: 'Plataformas',
    singular: 'plataforma',
    newLabel: 'Nueva plataforma',
    endpoint: '/api/platforms',
    labelField: 'name',
    fields: [{
      name: 'name',
      label: 'Nombre',
      type: 'text',
      required: true,
      placeholder: 'Plataforma de crowdtesting, marketplace…'
    }, {
      name: 'website',
      label: 'Web',
      type: 'url'
    }, {
      name: 'active',
      label: 'Activa',
      type: 'checkbox',
      default: true
    }, {
      name: 'wallet_id',
      label: 'Bolsa asociada (vacío si paga directamente al banco)',
      type: 'ref',
      ref: 'wallets',
      quickCreate: true
    }, {
      name: 'transfer_wallet_id',
      label: 'Destino habitual de transferencias',
      type: 'ref',
      ref: 'wallets',
      quickCreate: true
    }, {
      name: 'final_wallet_id',
      label: 'Destino final habitual (banco)',
      type: 'ref',
      ref: 'wallets',
      quickCreate: true
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea'
    }],
    columns: ['name', 'website', 'wallet_id', 'transfer_wallet_id', 'active']
  },
  wallets: {
    title: 'Bolsas',
    singular: 'bolsa',
    endpoint: '/api/wallets',
    labelField: 'name',
    fields: [],
    columns: []
  },
  'time-entries': {
    title: 'Horas',
    singular: 'registro de horas',
    endpoint: '/api/time-entries',
    fields: [{
      name: 'project_id',
      label: 'Proyecto',
      type: 'ref',
      ref: 'projects',
      required: true
    }, {
      name: 'task_id',
      label: 'Tarea',
      type: 'ref',
      ref: 'tasks'
    }, {
      name: 'date',
      label: 'Fecha',
      type: 'date',
      required: true,
      default: todayYmd
    }, {
      name: 'minutes',
      label: 'Horas',
      type: 'duration',
      required: true
    }, {
      name: 'description',
      label: 'Descripción',
      type: 'text'
    }, {
      name: 'billable',
      label: 'Facturable',
      type: 'checkbox',
      default: true
    }, {
      name: 'invoiced',
      label: 'Facturado',
      type: 'checkbox'
    }],
    columns: ['date', 'project_id', 'minutes', 'description', 'billable', 'invoiced']
  }
};
