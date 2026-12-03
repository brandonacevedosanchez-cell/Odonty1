const ACCESS_ACTION_LABELS = Object.freeze({
  'historia.listar': 'Listó la historia',
  'historia.ver_entrada': 'Abrió una consulta',
  'odontograma.ver': 'Vio el odontograma',
  'odontograma.historial': 'Vio el historial del odontograma',
  'alertas.ver': 'Vio las alertas',
});

export function clinicalHistoryAccessActionLabel(action) {
  return ACCESS_ACTION_LABELS[action] ?? action ?? '—';
}
