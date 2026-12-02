import { FIELD_LIMITS } from '../constants/fieldLimits.js';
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
  const { min, max } = FIELD_LIMITS.professionalRegistry;
  return new RegExp(`^[A-Za-z0-9-]{${min},${max}}$`).test(text)
    ? ''
    : `El registro profesional debe tener entre ${min} y ${max} letras, números o guiones.`;
}

export function validatePatientMinistryFields(values = {}) {
  const epsCode = String(values.eps_code ?? '').trim();
  const municipalityCode = String(values.residence_municipality_code ?? '').trim();
  const ethnicity = String(values.ethnicity ?? '').trim();
  const disability = String(values.disability ?? '').trim();
  const epsCodeLimit = FIELD_LIMITS.patientEpsCode;
  const municipalityCodeLimit = FIELD_LIMITS.patientMunicipalityCode;

  return {
    eps_code: !epsCode || new RegExp(`^[A-Za-z0-9]{${epsCodeLimit.min},${epsCodeLimit.max}}$`).test(epsCode)
      ? ''
      : `El código EPS debe tener entre ${epsCodeLimit.min} y ${epsCodeLimit.max} letras o números.`,
    residence_municipality_code: !municipalityCode || new RegExp(`^\\d{${municipalityCodeLimit.max}}$`).test(municipalityCode)
      ? ''
      : `El municipio de residencia debe tener ${municipalityCodeLimit.max} dígitos DIVIPOLA.`,
    occupation: validateOptionalText(values.occupation, FIELD_LIMITS.patientOccupation, 'La ocupación'),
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
    reps_code: !repsCode || new RegExp(`^\\d{${FIELD_LIMITS.clinicRepsCode.min},${FIELD_LIMITS.clinicRepsCode.max}}$`).test(repsCode)
      ? ''
      : `El código REPS debe tener entre ${FIELD_LIMITS.clinicRepsCode.min} y ${FIELD_LIMITS.clinicRepsCode.max} dígitos.`,
    reps_site_number: !siteNumber || new RegExp(`^\\d{${FIELD_LIMITS.clinicRepsSiteNumber.max}}$`).test(siteNumber)
      ? ''
      : `El número de sede debe tener ${FIELD_LIMITS.clinicRepsSiteNumber.max} dígitos.`,
  };
}
