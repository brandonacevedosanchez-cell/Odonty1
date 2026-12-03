import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCreateConsentBody,
  CONSENT_ACCEPTANCE_ERROR,
  consentStatusView,
  consentConfirmationReducer,
  consentConfirmationText,
  getConfirmedConsentAction,
  mapPendingConsentReason,
  requestIfAllowed,
  validateConsentDraft,
  validatePolicyDraft,
  validateRevokeReason,
} from '../src/utils/consents.js';
import { auditActionLabel, auditCategoryLabel } from '../src/utils/auditLabels.js';
import { FIELD_LIMITS } from '../src/constants/fieldLimits.js';

test('consent status presentation covers red, yellow, and green states', () => {
  assert.equal(consentStatusView({ has_valid_consent: false }).kind, 'missing');
  assert.equal(consentStatusView({
    has_valid_consent: true,
    needs_update: true,
    consent: { policy_version: '1.0' },
  }).kind, 'update');
  assert.equal(consentStatusView({
    has_valid_consent: true,
    needs_update: false,
    consent: { method: 'verbal', accepted_at: '2026-12-01T15:00:00Z' },
  }).kind, 'valid');
});

test('consent confirmation prevents submission until explicitly checked', async () => {
  let submissions = 0;
  const submit = async () => {
    submissions += 1;
  };

  assert.equal(getConfirmedConsentAction(false, submit), null);
  assert.equal(submissions, 0);
  assert.equal(CONSENT_ACCEPTANCE_ERROR, 'Debes confirmar la aceptación');

  const confirmedAction = getConfirmedConsentAction(true, submit);
  assert.equal(typeof confirmedAction, 'function');
  await confirmedAction();
  assert.equal(submissions, 1);
});

test('consent confirmation resets when the registration modal is reopened', () => {
  const accepted = consentConfirmationReducer(false, { type: 'set', confirmed: true });
  assert.equal(accepted, true);
  assert.equal(consentConfirmationReducer(accepted, { type: 'reset' }), false);
});

test('consent confirmation text identifies the patient or minor patient guardian', () => {
  assert.equal(
    consentConfirmationText({ is_minor: false }, { version: '2.1' }),
    'Confirmo que se le mostró la política de tratamiento de datos (versión 2.1) y que el paciente la aceptó.',
  );
  assert.equal(
    consentConfirmationText({ is_minor: true }, { version: '2.1' }),
    'Confirmo que se le mostró la política de tratamiento de datos (versión 2.1) y que su acudiente la aceptó.',
  );
});

test('adult consents omit signer fields while minors require valid guardian data', () => {
  const adult = { id: 8, is_minor: false };
  const adultValues = {
    method: 'firma_digital',
    signer_name: 'ignored',
    signer_document: 'bad',
    signer_relationship: 'ignored',
  };
  assert.deepEqual(validateConsentDraft(adult, adultValues), {});
  assert.deepEqual(buildCreateConsentBody(adult, adultValues), {
    patient_id: 8,
    method: 'firma_digital',
  });

  const minor = { id: 9, is_minor: true };
  assert.ok(validateConsentDraft(minor, { method: 'verbal' }).signer_name);
  const minorValues = {
    method: 'verbal',
    signer_name: 'Ana Ruiz',
    signer_document: '12345',
    signer_relationship: 'Madre',
  };
  assert.deepEqual(validateConsentDraft(minor, minorValues), {});
  assert.deepEqual(buildCreateConsentBody(minor, minorValues), {
    patient_id: 9,
    method: 'verbal',
    signer_name: 'Ana Ruiz',
    signer_document: '12345',
    signer_relationship: 'Madre',
  });
});

test('authorization names reject new symbols but preserve unchanged legacy values', () => {
  const patient = {
    id: 11,
    is_minor: true,
    guardian_full_name: "O'Brien123",
    guardian_relationship: 'Madre/123',
  };
  const unchangedValues = {
    method: 'firma_fisica',
    signer_name: patient.guardian_full_name,
    signer_document: '12345',
    signer_relationship: patient.guardian_relationship,
  };
  assert.deepEqual(validateConsentDraft(patient, unchangedValues), {});
  assert.equal(buildCreateConsentBody(patient, unchangedValues).signer_name, "O'Brien123");
  assert.equal(buildCreateConsentBody(patient, unchangedValues).signer_relationship, 'Madre/123');

  const changedValues = {
    ...unchangedValues,
    signer_name: 'María@',
    signer_relationship: 'Madre/otra',
  };
  assert.equal(
    validateConsentDraft(patient, changedValues).signer_name,
    'El nombre solo puede contener letras, espacios, apóstrofes y guiones',
  );
  assert.equal(
    validateConsentDraft(patient, changedValues).signer_relationship,
    'El nombre solo puede contener letras, espacios, apóstrofes y guiones',
  );
});

test('consent fields enforce contract lengths and method values', () => {
  const patient = { id: 1, is_minor: true };
  const values = {
    method: 'invalid',
    signer_name: 'A'.repeat(FIELD_LIMITS.signerName.max + 1),
    signer_document: '1'.repeat(FIELD_LIMITS.signerDocument.max + 1),
    signer_relationship: 'R'.repeat(FIELD_LIMITS.signerRelationship.max + 1),
    notes: 'N'.repeat(FIELD_LIMITS.consentNotes.max + 1),
  };
  const errors = validateConsentDraft(patient, values);
  assert.ok(errors.method);
  assert.ok(errors.signer_name);
  assert.ok(errors.signer_document);
  assert.ok(errors.signer_relationship);
  assert.ok(errors.notes);
});

test('consent required fields enforce their minimum lengths', () => {
  const errors = validateConsentDraft(
    { id: 2, is_minor: true },
    {
      method: 'firma_fisica',
      signer_name: 'AB',
      signer_document: '1234',
      signer_relationship: '',
    },
  );
  assert.ok(errors.signer_name);
  assert.ok(errors.signer_document);
  assert.ok(errors.signer_relationship);
  assert.ok(validateConsentDraft({ id: 2 }, { method: 'verbal' }).patient_status);
});

test('evidence links allow only valid HTTP and HTTPS URLs', () => {
  const patient = { id: 1, is_minor: false };
  const base = { method: 'verbal' };
  assert.equal(validateConsentDraft(patient, { ...base, evidence_url: 'https://example.test/firmado.pdf' }).evidence_url, undefined);
  assert.equal(validateConsentDraft(patient, { ...base, evidence_url: 'http://example.test/doc' }).evidence_url, undefined);
  assert.ok(validateConsentDraft(patient, { ...base, evidence_url: 'javascript:alert(1)' }).evidence_url);
  assert.ok(validateConsentDraft(patient, { ...base, evidence_url: 'data:text/plain,abc' }).evidence_url);
  assert.ok(validateConsentDraft(patient, {
    ...base,
    evidence_url: `https://example.test/${'x'.repeat(FIELD_LIMITS.evidenceUrl.max)}`,
  }).evidence_url);
});

test('revoke and policy drafts enforce contract ranges', () => {
  assert.ok(validateRevokeReason('no').length);
  assert.equal(validateRevokeReason('Lo solicitó el paciente'), '');
  assert.ok(validateRevokeReason('R'.repeat(FIELD_LIMITS.revokeReason.max + 1)));
  assert.ok(validatePolicyDraft({ version: '', text: 'short' }).version);
  assert.ok(validatePolicyDraft({ version: 'v'.repeat(FIELD_LIMITS.policyVersion.max + 1), text: 'x'.repeat(100) }).version);
  assert.ok(validatePolicyDraft({ version: '1.0', text: 'x'.repeat(FIELD_LIMITS.policyText.min - 1) }).text);
  assert.ok(validatePolicyDraft({
    version: '1.0',
    text: 'x'.repeat(FIELD_LIMITS.policyText.max + 1),
  }).text);
  assert.deepEqual(validatePolicyDraft({
    version: '1.0',
    text: 'x'.repeat(FIELD_LIMITS.policyText.min),
  }), {});
});

test('pending consent reasons and audit labels are localized', () => {
  assert.equal(mapPendingConsentReason('sin_autorizacion'), 'Sin autorización');
  assert.equal(mapPendingConsentReason('revocada'), 'La retiró');
  assert.equal(mapPendingConsentReason('version_anterior'), 'Versión anterior');
  assert.equal(auditCategoryLabel('Consent'), 'Pacientes');
  assert.equal(auditCategoryLabel('Authorization'), 'Pacientes');
  assert.equal(auditCategoryLabel('Pacientes'), 'Pacientes');
  assert.equal(auditActionLabel('CONSENT_REVOKED'), 'Autorización retirada');
  assert.equal(auditActionLabel('CONSENT_CREATED'), 'Autorización registrada');
  assert.equal(auditActionLabel('CONSENT_POLICY_PUBLISHED'), 'Política de datos publicada');
  assert.equal(auditActionLabel('AUTHORIZATION_RECORDED'), 'Autorización registrada');
});

test('permission guard does not invoke unauthorized consent endpoint loaders', async () => {
  let endpointCalls = 0;
  const loader = () => {
    endpointCalls += 1;
    return Promise.resolve('response');
  };
  assert.equal(await requestIfAllowed(false, loader), null);
  assert.equal(endpointCalls, 0);
  assert.equal(await requestIfAllowed(true, loader), 'response');
  assert.equal(endpointCalls, 1);
});
