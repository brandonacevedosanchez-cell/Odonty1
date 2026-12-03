import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import WhatsAppButton from '../../components/WhatsAppButton.jsx';
import WhatsAppDialog from '../../components/WhatsAppDialog.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import {
  buildPatientUpdate,
  checkPatient,
  createPatient,
  extractPatientIdFromConflict,
  getPatient,
  hasMedicalAlerts,
  listPatients,
  updatePatient,
} from '../../services/patientsService.js';
import { downloadClinicalHistoryPdf } from '../../services/clinicalHistoryService.js';
import PatientInvoicesSection from '../facturacion/PatientInvoicesSection.jsx';
import ConsentDialog from './ConsentDialog.jsx';
import PatientConsentCard from './PatientConsentCard.jsx';
import PendingConsentsPanel from './PendingConsentsPanel.jsx';
import { ApiError, getErrorMessage, getFieldErrors } from '../../utils/errors.js';
import { FIELD_LIMITS, maxLengthFor } from '../../constants/fieldLimits.js';
import { readPatientsQuery } from '../../utils/patientsSearch.js';
import {
  normalizeAlphanumericDocument,
  normalizePatientDocument,
  normalizePersonName,
  normalizePersonNameForSubmit,
  normalizePhone,
  personNameInputHandlers,
  validateContactPhone,
  validateDocument,
  validatePhone,
} from '../../utils/validators.js';
import { getPermissions, PERMISSIONS } from '../../utils/permissions.js';
import { whatsappAccess } from '../../utils/whatsapp.js';
import {
  isMinor,
  validateBirthDate,
  validateEmail,
  validateFullName,
  validateNameParts,
  validateOptionalText,
  validatePatientDocument,
  validatePatientNotes,
  validatePersonName,
  validateRequired,
} from '../../utils/validators.js';
import PatientClinicalFields, {
  DOCUMENT_TYPES,
  EpsField,
  GenderField,
  PatientMinistryFields,
  RequiredMark,
} from './PatientClinicalFields.jsx';
import { validatePatientMinistryFields } from '../../utils/ministryFields.js';
import ControlDialog from '../controles/ControlDialog.jsx';

const LIMIT = 10;
const OPTIONAL_TEXT_LIMITS = {
  address: FIELD_LIMITS.patientAddress,
  guardian_full_name: FIELD_LIMITS.patientGuardianName,
  guardian_relationship: FIELD_LIMITS.patientGuardianRelationship,
  emergency_contact_name: FIELD_LIMITS.patientEmergencyContactName,
  allergies: FIELD_LIMITS.patientAlerts,
  current_medications: FIELD_LIMITS.patientAlerts,
  medical_conditions: FIELD_LIMITS.patientAlerts,
};

const EMPTY_CREATE = {
  first_name: '',
  last_name: '',
  document_type: 'CC',
  document_number: '',
  email: '',
  phone_number: '',
  birth_date: '',
  gender: '',
  eps: '',
  eps_code: '',
  residence_municipality_code: '',
  occupation: '',
  ethnicity: '',
  disability: '',
  guardian_full_name: '',
  guardian_document_number: '',
  guardian_phone: '',
  guardian_relationship: '',
  allergies: '',
  current_medications: '',
  medical_conditions: '',
};

const EMPTY_EDIT = {
  full_name: '',
  document_type: 'CC',
  document_number: '',
  email: '',
  phone_number: '',
  birth_date: '',
  gender: '',
  blood_type: '',
  address: '',
  eps: '',
  eps_code: '',
  residence_municipality_code: '',
  occupation: '',
  ethnicity: '',
  disability: '',
  guardian_full_name: '',
  guardian_document_number: '',
  guardian_phone: '',
  guardian_relationship: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  allergies: '',
  current_medications: '',
  medical_conditions: '',
  notes: '',
};

function patientName(patient) {
  return patient?.full_name ?? patient?.name ?? '—';
}

function patientDocument(patient) {
  return [patient?.document_type, patient?.document_number].filter(Boolean).join(' ') || '—';
}

function toEditValues(patient) {
  return Object.fromEntries(
    Object.keys(EMPTY_EDIT).map((field) => [field, patient?.[field] ?? '']),
  );
}

function guardianErrors(values, minor, initialValues = {}) {
  if (!minor) return {};
  return {
    guardian_full_name:
      validateRequired(values.guardian_full_name, 'El nombre del responsable')
      || validatePersonName(values.guardian_full_name, initialValues.guardian_full_name)
      || validateOptionalText(values.guardian_full_name, OPTIONAL_TEXT_LIMITS.guardian_full_name, 'El nombre del responsable', initialValues.guardian_full_name),
    guardian_document_number: validateDocument(values.guardian_document_number, initialValues.guardian_document_number),
    guardian_phone: validatePhone(values.guardian_phone, initialValues.guardian_phone),
    guardian_relationship:
      validateRequired(values.guardian_relationship, 'El parentesco')
      || validatePersonName(values.guardian_relationship, initialValues.guardian_relationship, { lettersOnly: true })
      || validateOptionalText(values.guardian_relationship, OPTIONAL_TEXT_LIMITS.guardian_relationship, 'El parentesco', initialValues.guardian_relationship),
  };
}

export default function PatientsPage() {
  const toast = useToast();
  const { can, user } = usePermissions();
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const canView = can(PERMISSIONS.PATIENTS_VIEW);
  const canCreate = can(PERMISSIONS.PATIENTS_CREATE);
  const canEdit = can(PERMISSIONS.PATIENTS_EDIT);
  const canManageConsents = can(PERMISSIONS.CONSENTS_MANAGE);
  const canCreateControls = getPermissions(user).includes(PERMISSIONS.CONTROLS_CREATE);
  const canViewClinicalHistory = can(PERMISSIONS.CLINICAL_HISTORY_VIEW);
  const canViewAudit = can(PERMISSIONS.AUDIT_VIEW);
  const whatsapp = whatsappAccess(can);

  const location = useLocation();
  const quickCreateHandled = useRef('');
  const patientFromUrlHandled = useRef('');
  const queryFromUrl = readPatientsQuery(location.search);
  const patientIdFromUrl = new URLSearchParams(location.search).get('paciente');
  const [query, setQuery] = useState(queryFromUrl);
  const [debouncedQuery, setDebouncedQuery] = useState(queryFromUrl);
  const [offset, setOffset] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState(EMPTY_CREATE);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [check, setCheck] = useState(null);
  const [checkMessage, setCheckMessage] = useState(null);
  const [conflictPatientId, setConflictPatientId] = useState(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [patientsTab, setPatientsTab] = useState('directory');
  const [consentDialog, setConsentDialog] = useState(null);
  const [consentRefreshKey, setConsentRefreshKey] = useState(0);
  const [pendingRegistrationError, setPendingRegistrationError] = useState('');
  const [pendingRegistrationLoadingId, setPendingRegistrationLoadingId] = useState(null);

  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [editValues, setEditValues] = useState(EMPTY_EDIT);
  const [editError, setEditError] = useState('');
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [whatsappTarget, setWhatsappTarget] = useState(null);
  const [controlDialogOpen, setControlDialogOpen] = useState(false);

  const { data, loading, error, reload } = useAsync(
    () => listPatients({ search: debouncedQuery, limit: LIMIT, offset }),
    { enabled: canView, deps: [debouncedQuery, offset] },
  );

  // La URL manda cuando llega una búsqueda desde el topbar (incluida otra igual).
  useEffect(() => {
    setQuery(queryFromUrl);
    setOffset(0);
  }, [location.key, queryFromUrl]);

  // Acceso rápido del tablero: /pacientes?nuevo=1 abre el formulario una vez por navegación.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('nuevo') !== '1' || quickCreateHandled.current === location.key) return;
    quickCreateHandled.current = location.key;
    if (!canCreate || subscriptionReadOnly) return;
    openCreate();
  }, [canCreate, location.key, location.search, subscriptionReadOnly]);

  // Enlace directo a una ficha (por ejemplo, desde el error PHONE_NOT_WHATSAPP).
  useEffect(() => {
    if (!canView || !patientIdFromUrl || patientFromUrlHandled.current === location.key) return;
    patientFromUrlHandled.current = location.key;
    openPatient({ id: patientIdFromUrl });
  }, [canView, location.key, patientIdFromUrl]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOffset(0);
      setDebouncedQuery(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const patients = Array.isArray(data?.data) ? data.data : [];
  const total = Number.isFinite(data?.total) ? data.total : patients.length;
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const page = Math.floor(offset / LIMIT) + 1;

  const fullName = [values.first_name, values.last_name]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  const createIsMinor = isMinor(values.birth_date);
  const editIsMinor = isMinor(editValues.birth_date);

  const errors = useMemo(() => {
    const firstNameError = validateRequired(values.first_name, 'El nombre');
    const lastNameError = validateRequired(values.last_name, 'El apellido');
    const firstPersonNameError = validatePersonName(values.first_name);
    const lastPersonNameError = validatePersonName(values.last_name);
    const namePartsError = !firstNameError && !lastNameError && !firstPersonNameError && !lastPersonNameError
      ? validateNameParts(values.first_name, values.last_name)
      : '';
    return {
      first_name: firstNameError || firstPersonNameError || namePartsError,
      last_name: lastNameError || lastPersonNameError,
      document_type: validateRequired(values.document_type, 'El tipo de documento'),
      document_number: validatePatientDocument(values.document_number),
      email: validateEmail(values.email, FIELD_LIMITS.patientEmail),
      phone_number: validatePhone(values.phone_number),
      emergency_contact_phone: validateContactPhone(values.emergency_contact_phone),
      birth_date: validateBirthDate(values.birth_date),
      gender: validateRequired(values.gender, 'El sexo'),
      ...validatePatientMinistryFields(values),
      guardian_full_name: validateOptionalText(
        values.guardian_full_name,
        OPTIONAL_TEXT_LIMITS.guardian_full_name,
        'El nombre del responsable',
      ),
      guardian_relationship: validateOptionalText(
        values.guardian_relationship,
        OPTIONAL_TEXT_LIMITS.guardian_relationship,
        'El parentesco',
      ),
      allergies: validateOptionalText(values.allergies, OPTIONAL_TEXT_LIMITS.allergies, 'Las alergias'),
      current_medications: validateOptionalText(
        values.current_medications,
        OPTIONAL_TEXT_LIMITS.current_medications,
        'Los medicamentos actuales',
      ),
      medical_conditions: validateOptionalText(
        values.medical_conditions,
        OPTIONAL_TEXT_LIMITS.medical_conditions,
        'Las condiciones médicas',
      ),
      ...guardianErrors(values, createIsMinor),
    };
  }, [values, createIsMinor]);

  const editErrors = useMemo(() => ({
    full_name: validateFullName(editValues.full_name, selected?.full_name),
    document_type: validateRequired(editValues.document_type, 'El tipo de documento'),
    document_number: validatePatientDocument(editValues.document_number, selected?.document_number),
    email: validateEmail(editValues.email, FIELD_LIMITS.patientEmail, selected?.email),
    phone_number: validatePhone(editValues.phone_number, selected?.phone_number),
    emergency_contact_phone: validateContactPhone(editValues.emergency_contact_phone, selected?.emergency_contact_phone),
    birth_date: validateBirthDate(editValues.birth_date),
    gender: validateRequired(editValues.gender, 'El sexo'),
    address: validateOptionalText(editValues.address, OPTIONAL_TEXT_LIMITS.address, 'La dirección', selected?.address),
    ...validatePatientMinistryFields(editValues),
    guardian_full_name: validatePersonName(editValues.guardian_full_name, selected?.guardian_full_name)
      || validateOptionalText(
        editValues.guardian_full_name,
        OPTIONAL_TEXT_LIMITS.guardian_full_name,
        'El nombre del responsable',
        selected?.guardian_full_name,
      ),
    guardian_relationship: validatePersonName(
      editValues.guardian_relationship,
      selected?.guardian_relationship,
      { lettersOnly: true },
    ) || validateOptionalText(
      editValues.guardian_relationship,
      OPTIONAL_TEXT_LIMITS.guardian_relationship,
      'El parentesco',
      selected?.guardian_relationship,
    ),
    emergency_contact_name: validatePersonName(editValues.emergency_contact_name, selected?.emergency_contact_name)
      || validateOptionalText(
        editValues.emergency_contact_name,
        OPTIONAL_TEXT_LIMITS.emergency_contact_name,
        'El nombre del contacto de emergencia',
        selected?.emergency_contact_name,
      ),
    allergies: validateOptionalText(editValues.allergies, OPTIONAL_TEXT_LIMITS.allergies, 'Las alergias', selected?.allergies),
    current_medications: validateOptionalText(
      editValues.current_medications,
      OPTIONAL_TEXT_LIMITS.current_medications,
      'Los medicamentos actuales',
      selected?.current_medications,
    ),
    medical_conditions: validateOptionalText(
      editValues.medical_conditions,
      OPTIONAL_TEXT_LIMITS.medical_conditions,
      'Las condiciones médicas',
      selected?.medical_conditions,
    ),
    notes: validatePatientNotes(editValues.notes, selected?.notes),
    ...guardianErrors(editValues, editIsMinor, selected),
  }), [editValues, editIsMinor, selected]);

  const showError = (field) => serverErrors[field] || (touched[field] || touched.all ? errors[field] : '');
  const showEditError = (field) => editFieldErrors[field] || editErrors[field];

  const updateField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => ({ ...current, [field]: '' }));
    setCheck(null);
    setCheckMessage(null);
    setConflictPatientId(null);
    setFormError('');
  };
  const update = (field) => (event) => {
    let value = event.target.value;
    if (field === 'document_number') value = normalizePatientDocument(value);
    if (field === 'phone_number' || field === 'guardian_phone') value = normalizePhone(value);
    if (field === 'guardian_document_number') {
      value = normalizeAlphanumericDocument(value, FIELD_LIMITS.patientGuardianDocumentNumber);
    }
    updateField(field, value);
  };
  const personNameInput = (field, options = {}) => personNameInputHandlers(
    (value) => updateField(field, value),
    options,
  );
  const blur = (field) => () => setTouched((current) => ({ ...current, [field]: true }));

  function openCreate() {
    setValues(EMPTY_CREATE);
    setTouched({});
    setServerErrors({});
    setFormError('');
    setCheck(null);
    setCheckMessage(null);
    setConflictPatientId(null);
    setFormOpen(true);
  }

  async function verifyExisting({ silent = false } = {}) {
    if (checking) return null;
    const documentError = validatePatientDocument(values.document_number);
    if (documentError) {
      if (!silent) setFormError('Ingresa un número de documento válido para verificar si el paciente ya existe.');
      return null;
    }
    setChecking(true);
    setFormError('');
    setCheckMessage(null);
    try {
      const result = await checkPatient({
        documentType: values.document_type || 'CC',
        documentNumber: values.document_number.trim(),
      });
      setCheck(result ?? null);
      if (result?.exists) {
        setCheckMessage({
          type: 'info',
          text: 'Este paciente ya está registrado en tu clínica.',
        });
      } else if (!silent) {
        setCheckMessage({
          type: 'info',
          text: 'No encontramos un paciente con ese documento en tu clínica. Puedes registrarlo.',
        });
      }
      return result;
    } catch (checkError) {
      setCheck(null);
      setCheckMessage({
        type: 'info',
        text: `No pudimos verificar el documento (${getErrorMessage(checkError)}). Puedes guardar: si ya existe, la API responderá con el conflicto.`,
      });
      return null;
    } finally {
      setChecking(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (saving || subscriptionReadOnly) return;
    setTouched({ all: true });
    setFormError('');
    setServerErrors({});
    setConflictPatientId(null);
    if (Object.values(errors).some(Boolean)) return;

    setSaving(true);
    try {
      // La verificación es informativa: un fallo de red no bloquea el alta.
      let existing = check;
      if (!existing) {
        try {
          existing = await checkPatient({
            documentType: values.document_type || 'CC',
            documentNumber: values.document_number.trim(),
          });
          setCheck(existing);
        } catch (checkError) {
          if (!(checkError instanceof ApiError) || checkError.status !== 0) throw checkError;
          existing = null;
        }
      }

      if (existing?.exists) {
        setCheckMessage({
          type: 'info',
          text: 'Este paciente ya está registrado en tu clínica.',
        });
        return;
      }

      const patientPayload = {
        full_name: normalizePersonName(fullName),
        email: values.email.trim(),
        document_number: values.document_number.trim(),
        phone_number: values.phone_number.trim(),
        document_type: values.document_type,
        birth_date: values.birth_date,
        gender: values.gender,
        eps: values.eps || undefined,
        eps_code: values.eps_code.trim() || undefined,
        residence_municipality_code: values.residence_municipality_code.trim() || undefined,
        occupation: values.occupation.trim() || undefined,
        ethnicity: values.ethnicity || undefined,
        disability: values.disability || undefined,
        allergies: values.allergies || undefined,
        current_medications: values.current_medications || undefined,
        medical_conditions: values.medical_conditions || undefined,
        ...(createIsMinor
          ? {
              guardian_full_name: normalizePersonName(values.guardian_full_name),
              guardian_document_number: values.guardian_document_number.trim(),
              guardian_phone: values.guardian_phone.trim(),
              guardian_relationship: normalizePersonName(values.guardian_relationship, { lettersOnly: true }),
            }
          : {}),
      };
      const createdPatient = await createPatient(patientPayload);

      toast.success('Paciente registrado correctamente.');
      setFormOpen(false);
      setOffset(0);
      reload();
      if (canManageConsents) {
        const consentPatient = {
          ...patientPayload,
          ...(createdPatient && typeof createdPatient === 'object' ? createdPatient : {}),
          id: createdPatient?.id ?? createdPatient?.patient_id,
          full_name: createdPatient?.full_name ?? patientPayload.full_name,
          is_minor: createdPatient?.is_minor ?? createIsMinor,
          guardian_full_name: createdPatient?.guardian_full_name ?? patientPayload.guardian_full_name,
          guardian_document_number: createdPatient?.guardian_document_number ?? patientPayload.guardian_document_number,
          guardian_relationship: createdPatient?.guardian_relationship ?? patientPayload.guardian_relationship,
        };
        if (consentPatient.id != null) {
          setConsentDialog({ mode: 'register', patient: consentPatient, canSkip: true });
        } else {
          toast.info('El paciente se registró, pero el servidor no devolvió su identificador para abrir la autorización.');
        }
      }
    } catch (createError) {
      if (createError instanceof ApiError && (createError.status === 422 || createError.status === 400)) {
        const fieldErrors = getFieldErrors(createError);
        if (fieldErrors.full_name) {
          fieldErrors.first_name = fieldErrors.full_name;
          delete fieldErrors.full_name;
        }
        setServerErrors(fieldErrors);
        setFormError(Object.keys(fieldErrors).length ? '' : getErrorMessage(createError));
      } else if (createError instanceof ApiError && createError.status === 409) {
        const message = getErrorMessage(createError);
        setServerErrors({ document_number: message });
        setConflictPatientId(extractPatientIdFromConflict(message));
        setFormError(message);
      } else {
        setFormError(getErrorMessage(createError));
      }
    } finally {
      setSaving(false);
    }
  }

  async function openPatient(patient) {
    setSelected(patient);
    setEditValues(toEditValues(patient));
    setEditError('');
    setPdfError('');
    setEditFieldErrors({});
    setDetailLoading(true);
    try {
      const detail = await getPatient(patient.id);
      if (detail) {
        setSelected(detail);
        setEditValues(toEditValues(detail));
      }
    } catch (detailError) {
      setEditError(getErrorMessage(detailError));
    } finally {
      setDetailLoading(false);
    }
  }

  async function goToPatient(patientId) {
    if (!patientId) return;
    setFormOpen(false);
    setCheckMessage(null);
    setConflictPatientId(null);
    const found = patients.find((patient) => patient.id === patientId);
    await openPatient(found ?? { id: patientId });
  }

  async function openPendingConsent(pendingPatient) {
    if (!canManageConsents || !canView || !pendingPatient?.patient_id || pendingRegistrationLoadingId) return;
    setPendingRegistrationError('');
    setPendingRegistrationLoadingId(pendingPatient.patient_id);
    try {
      const patient = await getPatient(pendingPatient.patient_id);
      if (!patient?.id || typeof patient.is_minor !== 'boolean') {
        setPendingRegistrationError('No se recibió una ficha completa del paciente para determinar si es menor de edad.');
        return;
      }
      setConsentDialog({ mode: 'register', patient, canSkip: false });
    } catch (error) {
      setPendingRegistrationError(getErrorMessage(error));
    } finally {
      setPendingRegistrationLoadingId(null);
    }
  }

  function refreshConsentData() {
    setConsentRefreshKey((current) => current + 1);
    setPendingRegistrationError('');
  }

  function handleConsentSuccess() {
    setConsentDialog(null);
    refreshConsentData();
  }

  async function handleUpdate(event) {
    event.preventDefault();
    if (!selected || editSaving || subscriptionReadOnly) return;
    setEditError('');
    setEditFieldErrors({});
    if (Object.values(editErrors).some(Boolean)) return;
    const normalizedEditValues = { ...editValues };
    const nameFields = [
      ['full_name', false],
      ['guardian_full_name', false],
      ['guardian_relationship', true],
      ['emergency_contact_name', false],
    ];
    nameFields.forEach(([field, lettersOnly]) => {
      normalizedEditValues[field] = normalizePersonNameForSubmit(
        editValues[field],
        selected[field],
        { lettersOnly },
      );
    });
    const changes = buildPatientUpdate(selected, normalizedEditValues);
    if (Object.keys(changes).length === 0) {
      toast.info('No hay cambios por guardar.');
      return;
    }
    setEditSaving(true);
    try {
      const updated = await updatePatient(selected.id, changes);
      toast.success('Datos del paciente actualizados.');
      const next = updated && typeof updated === 'object' ? updated : { ...selected, ...normalizedEditValues };
      setSelected(next);
      setEditValues(toEditValues(next));
      reload({ silent: true });
    } catch (updateError) {
      const fieldErrors = getFieldErrors(updateError);
      setEditFieldErrors(fieldErrors);
      setEditError(Object.keys(fieldErrors).length ? '' : getErrorMessage(updateError));
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDownloadHistory() {
    if (!selected || pdfLoading) return;
    setPdfError('');
    setPdfLoading(true);
    let objectUrl = '';
    try {
      const pdf = await downloadClinicalHistoryPdf(selected.id);
      objectUrl = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `historia_clinica_${selected.document_number}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      setPdfError(getErrorMessage(error));
    } finally {
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setPdfLoading(false);
    }
  }

  const updateEdit = (field, value) => {
    let nextValue = value;
    if (field === 'document_number') {
      nextValue = normalizePatientDocument(value, selected?.document_number);
    }
    if (field === 'phone_number') nextValue = normalizePhone(value);
    setEditValues((current) => ({ ...current, [field]: nextValue }));
    setEditFieldErrors((current) => ({ ...current, [field]: '' }));
  };
  const editInput = (field) => {
    const nameOptions = {
      full_name: {},
      guardian_full_name: {},
      guardian_relationship: { lettersOnly: true },
      emergency_contact_name: {},
    }[field];
    return {
      value: editValues[field] ?? '',
      ...(nameOptions
        ? personNameInputHandlers(
          (value) => updateEdit(field, value),
          {
            ...nameOptions,
            maxLength: maxLengthFor(
              field === 'full_name'
                ? FIELD_LIMITS.patientFullName
                : field === 'guardian_full_name'
                  ? FIELD_LIMITS.patientGuardianName
                  : field === 'guardian_relationship'
                    ? FIELD_LIMITS.patientGuardianRelationship
                    : FIELD_LIMITS.patientEmergencyContactName,
              selected?.[field],
            ),
          },
        )
        : { onChange: (event) => updateEdit(field, event.target.value) }),
      disabled: !canEdit || editSaving,
    };
  };

  return (
    <>
      <PageHeader
        title="Pacientes"
        description="Consulta, registra y actualiza la información clínica de los pacientes de tu clínica."
        actions={
          canCreate && (
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              <Icon name="plus" size={17} /> Registrar paciente
            </button>
          )
        }
      />

      {formOpen && (
        <section className="panel section" aria-labelledby="patient-form-heading">
          <div className="module-section-heading">
            <div>
              <h2 className="panel__title" id="patient-form-heading">Nuevo paciente</h2>
              <p className="module-muted">
                Registro rápido. Los datos opcionales se completan después desde la ficha del paciente.
              </p>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFormOpen(false)} disabled={saving}>
              Cerrar formulario
            </button>
          </div>

          <form onSubmit={handleCreate} noValidate className="form form--spaced">
            {formError && (
              <Alert type="error">
                {formError}
                {conflictPatientId && (
                  <>
                    {' '}
                    <button type="button" className="link-button" onClick={() => goToPatient(conflictPatientId)}>
                      Ir a su ficha
                    </button>
                  </>
                )}
              </Alert>
            )}
            {!saving && !formError && checkMessage && (
              <Alert type={checkMessage.type}>
                {checkMessage.text}
                {check?.exists && check.patient_id && (
                  <>
                    {' '}
                    <button type="button" className="link-button" onClick={() => goToPatient(check.patient_id)}>
                      Ir a su ficha
                    </button>
                  </>
                )}
              </Alert>
            )}

            <p className="form__note">
              Los campos marcados con <RequiredMark /> son obligatorios.
            </p>

            <div className="module-form-grid">
              <label className="field">
                <span className="field__label">Nombres <RequiredMark /></span>
                <input
                  className="input"
                  value={values.first_name}
                  onChange={personNameInput('first_name', { maxLength: FIELD_LIMITS.patientFirstName.max }).onChange}
                  onPaste={personNameInput('first_name', { maxLength: FIELD_LIMITS.patientFirstName.max }).onPaste}
                  onBlur={blur('first_name')}
                  disabled={saving}
                  autoComplete="off"
                  maxLength={FIELD_LIMITS.patientFirstName.max}
                  required
                />
                {showError('first_name') && <p className="field__error">{showError('first_name')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Apellidos <RequiredMark /></span>
                <input
                  className="input"
                  value={values.last_name}
                  onChange={personNameInput('last_name', { maxLength: FIELD_LIMITS.patientLastName.max }).onChange}
                  onPaste={personNameInput('last_name', { maxLength: FIELD_LIMITS.patientLastName.max }).onPaste}
                  onBlur={blur('last_name')}
                  disabled={saving}
                  autoComplete="off"
                  maxLength={FIELD_LIMITS.patientLastName.max}
                  required
                />
                {showError('last_name') && <p className="field__error">{showError('last_name')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Tipo de documento <RequiredMark /></span>
                <select className="input patient-form-select" value={values.document_type} onChange={update('document_type')} disabled={saving} required>
                  {DOCUMENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
                {showError('document_type') && <p className="field__error">{showError('document_type')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Número de documento <RequiredMark /></span>
                <input
                  className="input"
                  value={values.document_number}
                  onChange={update('document_number')}
                  onBlur={blur('document_number')}
                  disabled={saving}
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.patientDocumentNumber.max}
                  autoComplete="off"
                  required
                />
                {showError('document_number') && <p className="field__error">{showError('document_number')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Correo electrónico <RequiredMark /></span>
                <input
                  className="input"
                  type="email"
                  value={values.email}
                  onChange={update('email')}
                  onBlur={blur('email')}
                  disabled={saving}
                  autoComplete="off"
                  maxLength={FIELD_LIMITS.patientEmail.max}
                  required
                />
                {showError('email') && <p className="field__error">{showError('email')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Teléfono <RequiredMark /></span>
                <input
                  className="input"
                  type="tel"
                  value={values.phone_number}
                  onChange={update('phone_number')}
                  onBlur={blur('phone_number')}
                  disabled={saving}
                  autoComplete="tel"
                  inputMode="numeric"
                  maxLength={FIELD_LIMITS.patientPhone.max}
                  required
                />
                {showError('phone_number') && <p className="field__error">{showError('phone_number')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Fecha de nacimiento <RequiredMark /></span>
                <input
                  className="input"
                  type="date"
                  value={values.birth_date}
                  onChange={update('birth_date')}
                  onBlur={blur('birth_date')}
                  disabled={saving}
                  required
                />
                {showError('birth_date') && <p className="field__error">{showError('birth_date')}</p>}
              </label>
              <label className="field">
                <span className="field__label">Sexo <RequiredMark /></span>
                <GenderField
                  value={values.gender}
                  onChange={(value) => updateField('gender', value)}
                  disabled={saving}
                  error={showError('gender')}
                  required
                />
              </label>
              <div className="field">
                <span className="field__label">EPS</span>
                <EpsField
                  value={values.eps}
                  onChange={(value) => updateField('eps', value)}
                  disabled={saving}
                  error={showError('eps')}
                />
              </div>
            </div>

            <PatientMinistryFields
              values={values}
              onChange={updateField}
              disabled={saving}
              errors={Object.fromEntries(
                Object.entries(errors).filter(([field, message]) => (
                  ['eps_code', 'residence_municipality_code', 'occupation', 'ethnicity', 'disability'].includes(field)
                  && message
                )),
              )}
            />

            {createIsMinor && (
              <>
                <div className="module-muted form-group-title">
                  <Icon name="users" size={15} /> Datos del responsable (obligatorios para menores de edad)
                </div>
                <div className="module-form-grid">
                  <label className="field">
                    <span className="field__label">Nombre del responsable <RequiredMark /></span>
                    <input
                      className="input"
                      maxLength={FIELD_LIMITS.patientGuardianName.max}
                      required
                      value={values.guardian_full_name}
                      onChange={personNameInput('guardian_full_name', { maxLength: FIELD_LIMITS.patientGuardianName.max }).onChange}
                      onPaste={personNameInput('guardian_full_name', { maxLength: FIELD_LIMITS.patientGuardianName.max }).onPaste}
                      disabled={saving}
                    />
                    {showError('guardian_full_name') && <p className="field__error">{showError('guardian_full_name')}</p>}
                  </label>
                  <label className="field">
                    <span className="field__label">Documento del responsable <RequiredMark /></span>
                    <input className="input" maxLength={FIELD_LIMITS.patientGuardianDocumentNumber.max} required {...{ value: values.guardian_document_number, onChange: update('guardian_document_number'), disabled: saving }} />
                    {showError('guardian_document_number') && <p className="field__error">{showError('guardian_document_number')}</p>}
                  </label>
                  <label className="field">
                    <span className="field__label">Teléfono del responsable <RequiredMark /></span>
                    <input className="input" type="tel" inputMode="numeric" autoComplete="tel" maxLength={FIELD_LIMITS.patientGuardianPhone.max} required {...{ value: values.guardian_phone, onChange: update('guardian_phone'), disabled: saving }} />
                    {showError('guardian_phone') && <p className="field__error">{showError('guardian_phone')}</p>}
                  </label>
                  <label className="field">
                    <span className="field__label">Parentesco <RequiredMark /></span>
                    <input
                      className="input"
                      maxLength={FIELD_LIMITS.patientGuardianRelationship.max}
                      required
                      value={values.guardian_relationship}
                      onChange={personNameInput('guardian_relationship', {
                        lettersOnly: true,
                        maxLength: FIELD_LIMITS.patientGuardianRelationship.max,
                      }).onChange}
                      onPaste={personNameInput('guardian_relationship', {
                        lettersOnly: true,
                        maxLength: FIELD_LIMITS.patientGuardianRelationship.max,
                      }).onPaste}
                      disabled={saving}
                    />
                    {showError('guardian_relationship') && <p className="field__error">{showError('guardian_relationship')}</p>}
                  </label>
                </div>
              </>
            )}

            <details className="form-collapsible section">
              <summary>
                <Icon name="alert-circle" size={16} /> Alertas médicas (opcional)
              </summary>
              <div className="module-form-grid form-collapsible__body">
                {[
                  ['allergies', 'Alergias'],
                  ['current_medications', 'Medicamentos actuales'],
                  ['medical_conditions', 'Condiciones médicas'],
                ].map(([field, label]) => (
                  <label className="field module-form-grid__wide" key={field}>
                    <span className="field__label">{label}</span>
                    <textarea
                      className="input module-textarea"
                      value={values[field]}
                      onChange={update(field)}
                      disabled={saving}
                      maxLength={FIELD_LIMITS.patientAlerts.max}
                      placeholder="Opcional"
                    />
                    <span className="field__hint">
                      {String(values[field] ?? '').length}/{FIELD_LIMITS.patientAlerts.max} caracteres.
                    </span>
                    {showError(field) && <p className="field__error">{showError(field)}</p>}
                  </label>
                ))}
              </div>
            </details>

            <div className="form__actions">
              <button type="button" className="btn btn--secondary" onClick={() => verifyExisting()} disabled={saving || checking}>
                {checking ? <Spinner size={16} /> : <Icon name="search" size={16} />} Verificar paciente
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => setFormOpen(false)} disabled={saving}>
                Cancelar
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving || subscriptionReadOnly}>
                {saving ? <Spinner size={16} /> : <Icon name="user-plus" size={17} />}
                {saving ? 'Guardando…' : 'Guardar paciente'}
              </button>
            </div>
          </form>
        </section>
      )}

      {selected && (
        <section className="panel section" aria-labelledby="patient-detail-heading">
          <div className="module-section-heading">
            <div>
              <h2 className="panel__title person-name" id="patient-detail-heading">{patientName(selected)}</h2>
              <p className="module-muted">
                Documento {patientDocument(selected)} · {selected.email || 'Sin correo'} · {selected.phone_number || 'Sin teléfono'}
                {selected.is_minor && <span className="badge badge--warning patient-minor-badge">Menor de edad</span>}
                {hasMedicalAlerts(selected) && <span className="badge badge--warning patient-minor-badge">Con alertas médicas</span>}
              </p>
            </div>
            <div className="module-section-heading__actions">
              {whatsapp.patient && selected.id != null && (
                <WhatsAppButton
                  onClick={() => setWhatsappTarget({ type: 'patient', id: selected.id, patientId: selected.id })}
                />
              )}
              {canViewAudit && selected.id != null && (
                <Link
                  className="btn btn--secondary btn--sm"
                  to={`/auditoria?entity_type=patient&entity_id=${encodeURIComponent(selected.id)}`}
                >
                  <Icon name="audit" size={15} /> Ver historial de cambios
                </Link>
              )}
              {canViewClinicalHistory && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleDownloadHistory}
                  disabled={pdfLoading || detailLoading || !selected.document_number}
                >
                  {pdfLoading ? <Spinner size={15} /> : <Icon name="download" size={15} />}
                  {pdfLoading ? 'Generando PDF…' : 'Descargar historia (PDF)'}
                </button>
              )}
              {canCreateControls && selected.id != null && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setControlDialogOpen(true)}
                  disabled={subscriptionReadOnly}
                  title={subscriptionReadOnly ? 'Tu suscripción está en solo lectura. Revisa Configuración.' : 'Crear control para este paciente'}
                >
                  <Icon name="clock" size={15} /> Crear control
                </button>
              )}
              {canCreateControls && subscriptionReadOnly && (
                <span className="field__error">Solo lectura: no se pueden crear controles.</span>
              )}
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSelected(null)}>Cerrar ficha</button>
            </div>
          </div>
          {canView && (
            <PatientConsentCard
              patient={selected}
              refreshKey={consentRefreshKey}
              detailLoading={detailLoading}
              onRegister={(patient) => setConsentDialog({ mode: 'register', patient, canSkip: false })}
              onRevoke={(patient) => setConsentDialog({ mode: 'revoke', patient, canSkip: false })}
            />
          )}
          {can(PERMISSIONS.BILLING_VIEW) && <PatientInvoicesSection patientId={selected.id} />}
          {detailLoading && <LoadingState message="Cargando detalle del paciente…" showSlowNotice={false} />}
          {editError && <Alert type="error">{editError}</Alert>}
          {pdfError && <Alert type="error">{pdfError}</Alert>}
          {!detailLoading && (
            <form onSubmit={handleUpdate} noValidate className="form form--spaced">
              <p className="module-muted">
                La edición es parcial: solo se envían los campos que cambian. Los campos marcados con <RequiredMark /> son obligatorios.
              </p>

              <div className="module-form-grid">
                <label className="field module-form-grid__wide">
                  <span className="field__label">Nombre completo <RequiredMark /></span>
                  <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientFullName, selected?.full_name)} required {...editInput('full_name')} />
                  {showEditError('full_name') && <p className="field__error">{showEditError('full_name')}</p>}
                </label>
                <label className="field">
                  <span className="field__label">Tipo de documento <RequiredMark /></span>
                  <select className="input patient-form-select" required {...editInput('document_type')}>
                    {DOCUMENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                  {showEditError('document_type') && <p className="field__error">{showEditError('document_type')}</p>}
                </label>
                <label className="field">
                  <span className="field__label">Número de documento <RequiredMark /></span>
                  <input className="input" inputMode="numeric" maxLength={maxLengthFor(FIELD_LIMITS.patientDocumentNumber, selected?.document_number)} required {...editInput('document_number')} />
                  {showEditError('document_number') && <p className="field__error">{showEditError('document_number')}</p>}
                </label>
                <label className="field">
                  <span className="field__label">Correo electrónico <RequiredMark /></span>
                  <input className="input" type="email" maxLength={maxLengthFor(FIELD_LIMITS.patientEmail, selected?.email)} required {...editInput('email')} />
                  {showEditError('email') && <p className="field__error">{showEditError('email')}</p>}
                </label>
                <label className="field">
                  <span className="field__label">Teléfono <RequiredMark /></span>
                  <input className="input" type="tel" inputMode="numeric" autoComplete="tel" maxLength={maxLengthFor(FIELD_LIMITS.patientPhone, selected?.phone_number)} required {...editInput('phone_number')} />
                  {showEditError('phone_number') && <p className="field__error">{showEditError('phone_number')}</p>}
                </label>

                <PatientClinicalFields
                  values={editValues}
                  originalValues={selected}
                  onChange={updateEdit}
                  disabled={!canEdit || editSaving}
                  errors={Object.fromEntries(
                    Object.entries(editErrors).filter(([, message]) => message),
                  )}
                  requireBirthDate
                  requireGender
                  isMinor={editIsMinor}
                  showMinistryFields
                />
              </div>

              {canEdit && (
                <div className="form__actions">
                  <button type="submit" className="btn btn--primary" disabled={editSaving || subscriptionReadOnly}>
                    {editSaving ? <Spinner size={16} /> : <Icon name="check" size={16} />}
                    {editSaving ? 'Guardando…' : 'Guardar cambios'}
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      )}

      <section className="panel section">
        {canManageConsents && (
          <div className="module-tabs consent-tabs" role="tablist" aria-label="Secciones de pacientes">
            <button
              type="button"
              role="tab"
              aria-selected={patientsTab === 'directory'}
              className={patientsTab === 'directory' ? 'module-tabs__active' : ''}
              onClick={() => setPatientsTab('directory')}
            >
              Directorio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={patientsTab === 'pending'}
              className={patientsTab === 'pending' ? 'module-tabs__active' : ''}
              onClick={() => setPatientsTab('pending')}
            >
              Autorizaciones pendientes
            </button>
          </div>
        )}

        {(!canManageConsents || patientsTab === 'directory') && (
          <>
            <div className="module-toolbar">
              <h2 className="panel__title">Directorio de pacientes</h2>
              <label className="search module-search">
                <Icon name="search" size={17} />
                <input
                  className="search__input"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar por nombre, correo o documento"
                  aria-label="Buscar pacientes"
                  maxLength={FIELD_LIMITS.searchQuery.max}
                  disabled={loading}
                />
              </label>
            </div>

            {loading && <LoadingState message="Cargando pacientes…" />}
            {!loading && error && <ErrorState message={error} onRetry={() => reload()} title="No se pudo cargar el listado" />}
            {!loading && !error && patients.length === 0 && (
              <EmptyState
                icon="users"
                title={query ? 'Sin resultados' : 'Aún no hay pacientes'}
                text={query ? 'Ningún paciente coincide con tu búsqueda.' : 'Cuando registres pacientes aparecerán aquí.'}
              />
            )}
            {!loading && !error && patients.length > 0 && (
              <>
                <div className="table-wrap">
                  <table className="table table--responsive">
                    <thead>
                      <tr>
                        <th scope="col">Paciente</th>
                        <th scope="col">Documento</th>
                        <th scope="col">Contacto</th>
                        <th scope="col">Nacimiento</th>
                        <th scope="col">EPS</th>
                        <th scope="col">Alertas</th>
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patients.map((patient) => (
                        <tr key={patient.id}>
                          <td data-label="Paciente">
                            <span className="cell-strong table-cell-truncate person-name" title={patientName(patient)}>{patientName(patient)}</span>
                            {patient.is_minor && <span className="badge badge--warning patient-minor-badge">Menor</span>}
                          </td>
                          <td data-label="Documento">
                            <span className="table-cell-truncate" title={patientDocument(patient)}>{patientDocument(patient)}</span>
                          </td>
                          <td data-label="Contacto">
                            <span className="cell-wrap table-cell-truncate" title={patient.email || '—'}>{patient.email || '—'}</span>
                            <span className="cell-wrap module-muted table-cell-truncate" title={patient.phone_number || '—'}>
                              {patient.phone_number || '—'}
                            </span>
                          </td>
                          <td data-label="Nacimiento">{patient.birth_date || '—'}</td>
                          <td data-label="EPS">{patient.eps || '—'}</td>
                          <td data-label="Alertas">
                            {hasMedicalAlerts(patient)
                              ? <span className="badge badge--warning">Sí</span>
                              : <span className="module-muted">—</span>}
                          </td>
                          <td data-label="Acciones">
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => openPatient(patient)}>
                              <Icon name="eye" size={15} /> {canEdit ? 'Ver / editar' : 'Ver ficha'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pagination" role="navigation" aria-label="Paginación de pacientes">
                  <span className="pagination__info">
                    {total > 0 ? `${offset + 1}–${Math.min(offset + LIMIT, total)} de ${total}` : '0 pacientes'}
                  </span>
                  <div className="pagination__actions">
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset((current) => Math.max(0, current - LIMIT))} disabled={offset === 0 || loading}>
                      Anterior
                    </button>
                    <span className="pagination__page">Página {page} de {pages}</span>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset((current) => current + LIMIT)} disabled={offset + LIMIT >= total || loading}>
                      Siguiente
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {canManageConsents && patientsTab === 'pending' && (
          <PendingConsentsPanel
            refreshKey={consentRefreshKey}
            canOpenRegistration={canView}
            loadingPatientId={pendingRegistrationLoadingId}
            registrationError={pendingRegistrationError}
            onRegister={openPendingConsent}
          />
        )}
      </section>

      <WhatsAppDialog
        key={consentRefreshKey}
        open={Boolean(whatsappTarget)}
        target={whatsappTarget}
        onClose={() => setWhatsappTarget(null)}
      />
      {consentDialog && (
        <ConsentDialog
          open
          patient={consentDialog.patient}
          mode={consentDialog.mode}
          canSkip={consentDialog.canSkip}
          onClose={() => setConsentDialog(null)}
          onRefresh={refreshConsentData}
          onSuccess={handleConsentSuccess}
        />
      )}
      <ControlDialog
        open={controlDialogOpen && Boolean(selected?.id)}
        mode="create"
        patientId={selected?.id}
        patientName={selected ? patientName(selected) : ''}
        onClose={() => setControlDialogOpen(false)}
        onSaved={() => {
          setControlDialogOpen(false);
          toast.success('Control creado correctamente.');
        }}
      />
    </>
  );
}
