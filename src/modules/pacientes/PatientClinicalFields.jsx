import Icon from '../../components/Icon.jsx';
import { FieldError } from '../../components/FormField.jsx';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import {
  PATIENT_ALERT_MAX_LENGTH,
  PATIENT_BLOOD_TYPES,
  PATIENT_DOCUMENT_TYPES,
  PATIENT_EPS_CODE_MAX_LENGTH,
  PATIENT_GENDERS,
  PATIENT_MUNICIPALITY_CODE_MAX_LENGTH,
} from '../../constants/apiValues.js';
import { EPS_OPTIONS, EPS_SELECT_OPTIONS } from '../../constants/eps.js';
import { FIELD_LIMITS, maxLengthFor } from '../../constants/fieldLimits.js';
import {
  normalizeAlphanumericDocument,
  normalizePhone,
  personNameInputHandlers,
} from '../../utils/validators.js';
import { PATIENT_DISABILITIES, PATIENT_ETHNICITIES } from '../../utils/ministryFields.js';

export const DOCUMENT_TYPES = PATIENT_DOCUMENT_TYPES;
export const BLOOD_TYPES = PATIENT_BLOOD_TYPES;
export const GENDER_OPTIONS = PATIENT_GENDERS;

export function RequiredMark() {
  return <span className="field__required" aria-hidden="true">*</span>;
}

function requiredMark(required) {
  return required ? <RequiredMark /> : null;
}

/** Select obligatorio de sexo. Solo acepta Masculino o Femenino. */
export function GenderField({ value, onChange, disabled = false, error = '', required = false, id }) {
  return (
    <>
      <select
        id={id}
        className="input patient-form-select"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required={required}
        aria-invalid={error ? 'true' : undefined}
      >
        <option value="" disabled={required}>
          {required ? 'Selecciona una opción' : 'Sin dato'}
        </option>
        {value && !GENDER_OPTIONS.includes(value) && (
          <option value={value}>{value}</option>
        )}
        {GENDER_OPTIONS.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
      <FieldError error={error} />
    </>
  );
}

/** Select con búsqueda para EPS. Incluye la opción Particular / Sin EPS. */
export function EpsField({ value, onChange, disabled = false, error = '', required = false, id }) {
  return (
    <>
      <SearchableSelect
        id={id}
        value={value ?? ''}
        onChange={onChange}
        options={EPS_SELECT_OPTIONS}
        placeholder="Selecciona una EPS"
        clearLabel="Sin especificar"
        allowEmpty
        disabled={disabled}
        required={required}
      />
      <span className="field__hint">
        {EPS_OPTIONS.length} EPS disponibles, más Particular / Sin EPS.
      </span>
      <FieldError error={error} />
    </>
  );
}

const ALERT_FIELDS = [
  ['allergies', 'Alergias'],
  ['current_medications', 'Medicamentos actuales'],
  ['medical_conditions', 'Condiciones médicas'],
];

export function PatientMinistryFields({ values, onChange, disabled = false, errors = {} }) {
  const fieldError = (name) => <FieldError error={errors[name]} />;
  const codeField = (name) => ({
    value: values[name] ?? '',
    onChange: (event) => onChange(
      name,
      event.target.value.replace(/\D/g, '').slice(0, PATIENT_MUNICIPALITY_CODE_MAX_LENGTH),
    ),
    disabled,
    inputMode: 'numeric',
    maxLength: PATIENT_MUNICIPALITY_CODE_MAX_LENGTH,
  });

  return (
    <details className="form-collapsible module-form-grid__wide">
      <summary>
        <Icon name="info" size={16} /> Datos para el Ministerio (opcional)
      </summary>
      <div className="module-form-grid form-collapsible__body">
        <label className="field">
          <span className="field__label">Código EPS</span>
          <input
            className="input"
            value={values.eps_code ?? ''}
            onChange={(event) => onChange('eps_code', event.target.value.toUpperCase())}
            disabled={disabled}
            maxLength={PATIENT_EPS_CODE_MAX_LENGTH}
            autoComplete="off"
          />
          <FieldError error={errors.eps_code} />
        </label>
        <label className="field">
          <span className="field__label">Municipio de residencia (DIVIPOLA)</span>
          <input className="input" {...codeField('residence_municipality_code')} />
          <FieldError error={errors.residence_municipality_code} />
        </label>
        <label className="field">
          <span className="field__label">Ocupación</span>
          <input
            className="input"
            value={values.occupation ?? ''}
            onChange={(event) => onChange('occupation', event.target.value)}
            disabled={disabled}
            maxLength={FIELD_LIMITS.patientOccupation.max}
          />
          <FieldError error={errors.occupation} />
        </label>
        <label className="field">
          <span className="field__label">Etnia</span>
          <select
            className="input"
            value={values.ethnicity ?? ''}
            onChange={(event) => onChange('ethnicity', event.target.value)}
            disabled={disabled}
            aria-invalid={errors.ethnicity ? 'true' : undefined}
          >
            <option value="">Sin dato</option>
            {PATIENT_ETHNICITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldError('ethnicity')}
        </label>
        <label className="field">
          <span className="field__label">Discapacidad</span>
          <select
            className="input"
            value={values.disability ?? ''}
            onChange={(event) => onChange('disability', event.target.value)}
            disabled={disabled}
            aria-invalid={errors.disability ? 'true' : undefined}
          >
            <option value="">Sin dato</option>
            {PATIENT_DISABILITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldError('disability')}
        </label>
      </div>
    </details>
  );
}

/**
 * Campos clínicos de PatientCreateIn y PatientUpdateIn.
 * Los cuatro datos del responsable solo se muestran (y se exigen) cuando el
 * paciente es menor de edad según birth_date.
 */
export default function PatientClinicalFields({
  values,
  originalValues = {},
  onChange,
  disabled = false,
  showDocumentType = false,
  showNotes = true,
  showAlerts = true,
  alertsCollapsible = false,
  requireBirthDate = false,
  requireGender = false,
  isMinor: isMinorPatient = false,
  showMinistryFields = false,
  errors = {},
}) {
  const fieldError = (name) => <FieldError error={errors[name]} />;
  const field = (name) => {
    const personNameOptions = {
      guardian_full_name: { limit: FIELD_LIMITS.patientGuardianName },
      guardian_relationship: {
        limit: FIELD_LIMITS.patientGuardianRelationship,
        lettersOnly: true,
      },
      emergency_contact_name: { limit: FIELD_LIMITS.patientEmergencyContactName },
    }[name];
    const updateValue = (rawValue) => {
      let value = rawValue;
      if (name === 'guardian_document_number') {
        value = normalizeAlphanumericDocument(
          value,
          FIELD_LIMITS.patientGuardianDocumentNumber,
          originalValues?.guardian_document_number,
        );
      }
      if (name === 'guardian_phone' || name === 'emergency_contact_phone') {
        value = normalizePhone(value);
      }
      onChange(name, value);
    };
    const inputHandlers = personNameOptions
      ? personNameInputHandlers(
        updateValue,
        {
          lettersOnly: personNameOptions.lettersOnly,
          maxLength: maxLengthFor(personNameOptions.limit, originalValues?.[name]),
        },
      )
      : { onChange: (event) => updateValue(event.target.value) };
    return {
      value: values[name] ?? '',
      ...inputHandlers,
      disabled,
    };
  };

  const alerts = (
    <>
      {ALERT_FIELDS.map(([name, label]) => (
        <label className="field module-form-grid__wide" key={name}>
          <span className="field__label">{label}</span>
          <textarea
            className="input module-textarea"
            placeholder="Opcional"
            maxLength={maxLengthFor(FIELD_LIMITS.patientAlerts, originalValues?.[name])}
            {...field(name)}
          />
          <span className="field__hint">
            {String(values[name] ?? '').length} / {PATIENT_ALERT_MAX_LENGTH} caracteres
          </span>
          {fieldError(name)}
        </label>
      ))}
    </>
  );

  return (
    <>
      {showDocumentType && (
        <label className="field">
          <span className="field__label">Tipo de documento</span>
          <select className="input patient-form-select" {...field('document_type')}>
            {DOCUMENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          {fieldError('document_type')}
        </label>
      )}
      <label className="field">
        <span className="field__label">Fecha de nacimiento {requiredMark(requireBirthDate)}</span>
        <input className="input" type="date" required={requireBirthDate} {...field('birth_date')} />
        {fieldError('birth_date')}
      </label>
      <label className="field">
        <span className="field__label">Sexo {requiredMark(requireGender)}</span>
        <GenderField
          value={values.gender}
          onChange={(value) => onChange('gender', value)}
          disabled={disabled}
          error={errors.gender}
          required={requireGender}
        />
      </label>
      <label className="field">
        <span className="field__label">Tipo de sangre</span>
        <select className="input" {...field('blood_type')}>
          <option value="">Sin dato</option>
          {BLOOD_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        {fieldError('blood_type')}
      </label>
      <div className="field">
        <span className="field__label">EPS</span>
        <EpsField
          value={values.eps}
          onChange={(value) => onChange('eps', value)}
          disabled={disabled}
          error={errors.eps}
        />
      </div>
      <label className="field module-form-grid__wide">
        <span className="field__label">Dirección</span>
        <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientAddress, originalValues.address)} placeholder="Opcional" {...field('address')} />
        {fieldError('address')}
      </label>

      {showAlerts && (
        alertsCollapsible ? (
          <details className="form-collapsible module-form-grid__wide">
            <summary>
              <Icon name="alert-circle" size={16} /> Alertas médicas (opcional)
            </summary>
            <div className="module-form-grid form-collapsible__body">{alerts}</div>
          </details>
        ) : (
          <>
            <div className="module-form-grid__wide module-muted form-group-title">
              <Icon name="alert-circle" size={15} /> Alertas médicas
            </div>
            {alerts}
          </>
        )
      )}

      {isMinorPatient && (
        <>
          <div className="module-form-grid__wide module-muted form-group-title">
            <Icon name="users" size={15} /> Datos del responsable (obligatorios para menores de edad)
          </div>
          <label className="field">
            <span className="field__label">Nombre del responsable <RequiredMark /></span>
            <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientGuardianName, originalValues.guardian_full_name)} required {...field('guardian_full_name')} />
            {fieldError('guardian_full_name')}
          </label>
          <label className="field">
            <span className="field__label">Documento del responsable <RequiredMark /></span>
            <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientGuardianDocumentNumber, originalValues.guardian_document_number)} required {...field('guardian_document_number')} />
            {fieldError('guardian_document_number')}
          </label>
          <label className="field">
            <span className="field__label">Teléfono del responsable <RequiredMark /></span>
            <input className="input" type="tel" inputMode="numeric" autoComplete="tel" maxLength={maxLengthFor(FIELD_LIMITS.patientGuardianPhone, originalValues.guardian_phone)} required {...field('guardian_phone')} />
            {fieldError('guardian_phone')}
          </label>
          <label className="field">
            <span className="field__label">Parentesco <RequiredMark /></span>
            <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientGuardianRelationship, originalValues.guardian_relationship)} required {...field('guardian_relationship')} />
            {fieldError('guardian_relationship')}
          </label>
        </>
      )}

      <div className="module-form-grid__wide module-muted form-group-title">
        <Icon name="info" size={15} /> Contacto de emergencia
      </div>
      <label className="field">
        <span className="field__label">Nombre del contacto</span>
        <input className="input" maxLength={maxLengthFor(FIELD_LIMITS.patientEmergencyContactName, originalValues.emergency_contact_name)} placeholder="Opcional" {...field('emergency_contact_name')} />
        {fieldError('emergency_contact_name')}
      </label>
      <label className="field">
        <span className="field__label">Teléfono del contacto</span>
        <input className="input" type="tel" inputMode="numeric" autoComplete="tel" maxLength={maxLengthFor(FIELD_LIMITS.patientEmergencyContactPhone, originalValues.emergency_contact_phone)} placeholder="Opcional" {...field('emergency_contact_phone')} />
        {fieldError('emergency_contact_phone')}
      </label>

      {showNotes && (
        <label className="field module-form-grid__wide">
          <span className="field__label">Notas</span>
          <textarea
            className="input module-textarea"
            placeholder="Opcional"
            maxLength={maxLengthFor(FIELD_LIMITS.patientNotes, originalValues.notes)}
            {...field('notes')}
          />
          <span className="field__hint">
            {String(values.notes ?? '').length} / {FIELD_LIMITS.patientNotes.max} caracteres
          </span>
          {fieldError('notes')}
        </label>
      )}
      {showMinistryFields && (
        <PatientMinistryFields
          values={values}
          onChange={onChange}
          disabled={disabled}
          errors={errors}
        />
      )}
    </>
  );
}
