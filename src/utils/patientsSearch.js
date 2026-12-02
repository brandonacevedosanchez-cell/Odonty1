// Búsqueda de pacientes compartida entre el topbar y la página.
// Mantiene el formato de la URL en un solo lugar para que ambas vistas coincidan.

export const PATIENTS_SEARCH_PATH = '/pacientes';
export const PATIENTS_SEARCH_PARAM = 'q';

/** Arma /pacientes?q=<texto> con el texto recortado y codificado. */
export function buildPatientsSearchPath(text = '') {
  const value = String(text ?? '').trim();
  if (!value) return PATIENTS_SEARCH_PATH;
  const params = new URLSearchParams({ [PATIENTS_SEARCH_PARAM]: value });
  return `${PATIENTS_SEARCH_PATH}?${params.toString()}`;
}

/** Lee el parámetro q de una cadena de consulta o de un URLSearchParams. */
export function readPatientsQuery(search = '') {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  return (params?.get?.(PATIENTS_SEARCH_PARAM) ?? '').trim();
}
