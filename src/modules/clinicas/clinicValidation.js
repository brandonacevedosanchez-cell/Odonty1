import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { validateEmail, validateFullName, validatePassword } from '../../utils/validators.js';

export const CLINIC_FILE_MAX_SIZE = 5 * 1024 * 1024;
export const CLINIC_FILE_ACCEPT = 'application/pdf,.pdf';
const PDF_MIME = 'application/pdf';
const PDF_EXTENSION = 'pdf';
const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function calculateNitCheckDigit(nit) {
  const digits = String(nit ?? '');
  if (!/^\d+$/.test(digits) || digits.length > NIT_WEIGHTS.length) return '';

  const reversed = [...digits].reverse();
  const sum = reversed.reduce((total, digit, index) => total + Number(digit) * NIT_WEIGHTS[index], 0);
  const remainder = sum % 11;
  return String(remainder < 2 ? remainder : 11 - remainder);
}

/**
 * POST /clinics/register acepta únicamente PDF de máximo 5 MB por archivo.
 * El backend además valida la firma real del PDF; el cliente valida tipo y tamaño.
 */
export function validateClinicFile(file, label) {
  if (!file) return `Selecciona el archivo de ${label}.`;
  const extension = file.name.split('.').pop()?.toLowerCase();
  const validMime = file.type === PDF_MIME;
  if (!validMime || extension !== PDF_EXTENSION) return 'El archivo debe ser un PDF.';
  if (file.size === 0) return 'El archivo está vacío.';
  if (file.size > CLINIC_FILE_MAX_SIZE) return 'El archivo no puede superar los 5 MB.';
  return '';
}

export function validateClinicRegistration(values, files) {
  const clinicName = String(values.clinic_name ?? '').trim();
  const nit = String(values.nit ?? '').trim();
  const documentNumber = String(values.document_number ?? '').trim();
  const phoneNumber = String(values.phone_number ?? '').trim();
  const { clinicName: nameLimit, clinicNit, clinicAdminDocumentNumber, clinicAdminPhoneNumber } = FIELD_LIMITS;

  return {
    clinic_name: !clinicName
      ? 'El nombre de la clínica es obligatorio.'
      : clinicName.length < nameLimit.min
        ? `El nombre de la clínica debe tener al menos ${nameLimit.min} caracteres.`
        : clinicName.length > nameLimit.max
          ? `El nombre de la clínica debe tener máximo ${nameLimit.max} caracteres.`
          : '',
    nit: !nit
      ? 'El NIT es obligatorio.'
      : !/^\d+$/.test(nit)
        ? 'El NIT solo puede contener números.'
        : nit.length > clinicNit.max
          ? `El NIT debe tener máximo ${clinicNit.max} dígitos.`
          : '',
    nit_dv: !values.nit_dv
      ? 'El dígito de verificación es obligatorio.'
      : new RegExp(`^\\d{${FIELD_LIMITS.clinicNitDv.max}}$`).test(values.nit_dv)
        ? ''
        : `El dígito de verificación debe ser un número de ${FIELD_LIMITS.clinicNitDv.max} dígito.`,
    email: validateEmail(values.email),
    document_number: !documentNumber
      ? 'El número de documento es obligatorio.'
      : !/^\d+$/.test(documentNumber)
        ? 'El documento solo puede contener números.'
        : documentNumber.length < clinicAdminDocumentNumber.min
          || documentNumber.length > clinicAdminDocumentNumber.validationMax
          ? `El documento debe tener entre ${clinicAdminDocumentNumber.min} y ${clinicAdminDocumentNumber.validationMax} dígitos.`
          : documentNumber.length > clinicAdminDocumentNumber.max
            ? `El documento debe tener máximo ${clinicAdminDocumentNumber.max} caracteres.`
            : '',
    full_name: validateFullName(values.full_name),
    phone_number: !phoneNumber
      ? 'El teléfono es obligatorio.'
      : !/^\d+$/.test(phoneNumber)
        ? 'El teléfono solo puede contener números.'
        : phoneNumber.length !== clinicAdminPhoneNumber.validationExact
          ? `El teléfono debe tener exactamente ${clinicAdminPhoneNumber.validationExact} dígitos.`
          : phoneNumber.length > clinicAdminPhoneNumber.max
            ? `El teléfono debe tener máximo ${clinicAdminPhoneNumber.max} caracteres.`
            : '',
    password: validatePassword(values.password),
    cedula_file: validateClinicFile(files.cedula_file, 'la cédula'),
    rut_file: validateClinicFile(files.rut_file, 'el RUT'),
    camara_comercio_file: validateClinicFile(
      files.camara_comercio_file,
      'el certificado de Cámara de Comercio',
    ),
  };
}

export const hasClinicErrors = (errors) => Object.values(errors).some(Boolean);
