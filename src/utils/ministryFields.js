import { validateOptionalText } from './validators.js';

export const PATIENT_ETHNICITIES = Object.freeze([
  ['indigena', 'Indígena'],
  ['rom', 'Rom'],
  ['raizal', 'Raizal'],
  ['palenquero', 'Palenquero'],
  ['negro_afrocolombiano', 'Negro / afrocolombiano'],
  ['ninguna', 'Ninguna'],
]);

export const PATIENT_DISABILITIES = Object.freeze([
  ['ninguna', 'Ninguna'],
  ['fisica', 'Física'],
  ['auditiva', 'Auditiva'],
  ['visual', 'Visual'],
  ['sordoceguera', 'Sordoceguera'],
  ['intelectual', 'Intelectual'],
  ['psicosocial', 'Psicosocial'],
  ['multiple', 'Múltiple'],
]);

const PATIENT_ETHNICITY_VALUES = new Set(PATIENT_ETHNICITIES.map(([value]) => value));
const PATIENT_DISABILITY_VALUES = new Set(PATIENT_DISABILITIES.map(([value]) => value));

export function validateProfessionalRegistry(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^[A-Za-z0-9-]{4,20}$/.test(text)
    ? ''
    : 'El registro profesional debe tener entre 4 y 20 letras, números o guiones.';
}

export function validatePatientMinistryFields(values = {}) {
  const epsCode = String(values.eps_code ?? '').trim();
  const municipalityCode = String(values.residence_municipality_code ?? '').trim();
  const ethnicity = String(values.ethnicity ?? '').trim();
  const disability = String(values.disability ?? '').trim();

  return {
    eps_code: !epsCode || /^[A-Za-z0-9]{3,10}$/.test(epsCode)
      ? ''
      : 'El código EPS debe tener entre 3 y 10 letras o números.',
    residence_municipality_code: !municipalityCode || /^\d{5}$/.test(municipalityCode)
      ? ''
      : 'El municipio de residencia debe tener 5 dígitos DIVIPOLA.',
    occupation: validateOptionalText(values.occupation, 100, 'La ocupación'),
    ethnicity: !ethnicity || PATIENT_ETHNICITY_VALUES.has(ethnicity)
      ? ''
      : 'Selecciona un grupo étnico válido.',
    disability: !disability || PATIENT_DISABILITY_VALUES.has(disability)
      ? ''
      : 'Selecciona una condición de discapacidad válida.',
  };
}

export function validateClinicRepsFields(values = {}) {
  const repsCode = String(values.reps_code ?? '').trim();
  const siteNumber = String(values.reps_site_number ?? '').trim();

  return {
    reps_code: !repsCode || /^\d{10,12}$/.test(repsCode)
      ? ''
      : 'El código REPS debe tener entre 10 y 12 dígitos.',
    reps_site_number: !siteNumber || /^\d{2}$/.test(siteNumber)
      ? ''
      : 'El número de sede debe tener 2 dígitos.',
  };
}
