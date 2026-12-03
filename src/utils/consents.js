import { FIELD_LIMITS, isOverLimit } from '../constants/fieldLimits.js';
import { formatBogotaDateTime } from './format.js';
import { normalizePersonNameForSubmit, validatePersonName } from './validators.js';

export const CONSENT_METHODS = Object.freeze([
  { value: 'firma_fisica', label: 'Firmó en papel' },
  { value: 'firma_digital', label: 'Firmó en tablet' },
  { value: 'verbal', label: 'Lo autorizó de palabra' },
]);

export const CONSENT_ACCEPTANCE_ERROR = 'Debes confirmar la aceptación';

export function consentConfirmationReducer(confirmed, action) {
  if (action.type === 'reset') return false;
  if (action.type === 'set') return Boolean(action.confirmed);
  return confirmed;
}

export function getConfirmedConsentAction(confirmed, action) {
  return confirmed ? action : null;
}

export function consentConfirmationText(patient, policy) {
  const acceptor = patient?.is_minor ? 'su acudiente' : 'el paciente';
  return `Confirmo que se le mostró la política de tratamiento de datos (versión ${policy?.version ?? '—'}) y que ${acceptor} la aceptó.`;
}

const CONSENT_METHOD_LABELS = Object.freeze(
  Object.fromEntries(CONSENT_METHODS.map(({ value, label }) => [value, label])),
);

export function consentMethodLabel(method) {
  return CONSENT_METHOD_LABELS[method] ?? method ?? '—';
}

export function consentStatusView(status) {
  if (!status?.has_valid_consent) {
    return {
      color: 'danger',
      title: 'Sin autorización de datos',
      action: 'Registrar autorización',
      kind: 'missing',
    };
  }
  if (status.needs_update) {
    return {
      color: 'warning',
      title: `Autorizó la versión ${status.consent?.policy_version ?? 'anterior'}; hay una nueva`,
      action: 'Actualizar autorización',
      kind: 'update',
    };
  }
  return {
    color: 'success',
    title: `Autorizó el ${formatBogotaDateTime(status.consent?.accepted_at)} por ${consentMethodLabel(status.consent?.method)}`,
    action: 'Retirar autorización',
    kind: 'valid',
  };
}

export function mapPendingConsentReason(reason) {
  return ({
    sin_autorizacion: 'Sin autorización',
    revocada: 'La retiró',
    version_anterior: 'Versión anterior',
  })[reason] ?? String(reason ?? '—');
}

function validateBoundedText(value, fieldLimit, label, { required = false, initialValue = '' } = {}) {
  const text = String(value ?? '');
  const trimmed = text.trim();
  if (required && !trimmed) return `${label} es obligatorio.`;
  if (trimmed && trimmed.length < (fieldLimit.min ?? 0)) {
    return `${label} debe tener al menos ${fieldLimit.min} caracteres.`;
  }
  if (isOverLimit(text, fieldLimit, initialValue)) {
    return `${label} debe tener máximo ${fieldLimit.max} caracteres.`;
  }
  return '';
}

export function validateConsentDraft(patient, values = {}) {
  const errors = {};
  if (!patient?.id) errors.patient_id = 'No se encontró el paciente.';
  if (typeof patient?.is_minor !== 'boolean') errors.patient_status = 'No se pudo determinar la edad del paciente.';
  if (!CONSENT_METHOD_LABELS[values.method]) errors.method = 'Selecciona el método de autorización.';

  if (patient?.is_minor) {
    const signerFields = [
      ['signer_name', FIELD_LIMITS.signerName, 'El nombre del acudiente'],
      ['signer_document', FIELD_LIMITS.signerDocument, 'El documento del acudiente'],
      ['signer_relationship', FIELD_LIMITS.signerRelationship, 'El parentesco del acudiente'],
    ];
    signerFields.forEach(([field, fieldLimit, label]) => {
      const personNameError = field === 'signer_name'
        ? validatePersonName(values[field], patient?.guardian_full_name)
        : field === 'signer_relationship'
          ? validatePersonName(values[field], patient?.guardian_relationship, { lettersOnly: true })
          : '';
      const error = personNameError
        || validateBoundedText(values[field], fieldLimit, label, {
          required: true,
          initialValue: field === 'signer_name'
            ? patient?.guardian_full_name
            : field === 'signer_relationship'
              ? patient?.guardian_relationship
              : '',
        });
      if (error) errors[field] = error;
    });
  }

  const evidenceUrl = String(values.evidence_url ?? '').trim();
  if (evidenceUrl.length > FIELD_LIMITS.evidenceUrl.max) {
    errors.evidence_url = `El enlace debe tener máximo ${FIELD_LIMITS.evidenceUrl.max} caracteres.`;
  } else if (evidenceUrl) {
    try {
      const url = new URL(evidenceUrl);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
        errors.evidence_url = 'Ingresa un enlace válido que comience por http:// o https://.';
      }
    } catch {
      errors.evidence_url = 'Ingresa un enlace válido que comience por http:// o https://.';
    }
  }

  const notesError = validateBoundedText(values.notes, FIELD_LIMITS.consentNotes, 'Las notas');
  if (notesError) errors.notes = notesError;
  return errors;
}

export function buildCreateConsentBody(patient, values = {}) {
  const body = {
    patient_id: patient.id,
    method: values.method,
    ...(patient.is_minor
      ? {
          signer_name: normalizePersonNameForSubmit(values.signer_name, patient.guardian_full_name),
          signer_document: String(values.signer_document ?? '').trim(),
          signer_relationship: normalizePersonNameForSubmit(
            values.signer_relationship,
            patient.guardian_relationship,
            { lettersOnly: true },
          ),
        }
      : {}),
  };
  const evidenceUrl = String(values.evidence_url ?? '').trim();
  const notes = String(values.notes ?? '').trim();
  if (evidenceUrl) body.evidence_url = evidenceUrl;
  if (notes) body.notes = notes;
  return body;
}

export function validateRevokeReason(reason) {
  return validateBoundedText(reason, FIELD_LIMITS.revokeReason, 'El motivo', { required: true });
}

export function validatePolicyDraft(values = {}) {
  const errors = {};
  const version = String(values.version ?? '').trim();
  if (!version) errors.version = 'La versión es obligatoria.';
  else if (version.length < FIELD_LIMITS.policyVersion.min || version.length > FIELD_LIMITS.policyVersion.max) {
    errors.version = `La versión debe tener entre ${FIELD_LIMITS.policyVersion.min} y ${FIELD_LIMITS.policyVersion.max} caracteres.`;
  }

  const text = String(values.text ?? '');
  if (text.trim().length < FIELD_LIMITS.policyText.min) {
    errors.text = `El texto debe tener al menos ${FIELD_LIMITS.policyText.min} caracteres.`;
  } else if (text.length > FIELD_LIMITS.policyText.max) {
    errors.text = `El texto debe tener máximo ${FIELD_LIMITS.policyText.max.toLocaleString('es-CO')} caracteres.`;
  }
  return errors;
}

export function requestIfAllowed(allowed, callback) {
  return allowed ? callback() : Promise.resolve(null);
}
