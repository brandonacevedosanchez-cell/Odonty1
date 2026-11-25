import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateClinicRepsFields,
  validatePatientMinistryFields,
  validateProfessionalRegistry,
} from '../src/utils/ministryFields.js';

test('valida registro profesional ReTHUS opcional y sus límites', () => {
  assert.equal(validateProfessionalRegistry(''), '');
  assert.equal(validateProfessionalRegistry('AB12-34'), '');
  assert.ok(validateProfessionalRegistry('A12'));
  assert.ok(validateProfessionalRegistry('a'.repeat(21)));
  assert.ok(validateProfessionalRegistry('AB_123'));
});

test('valida campos ministeriales opcionales del paciente', () => {
  assert.deepEqual(validatePatientMinistryFields({}), {
    eps_code: '',
    residence_municipality_code: '',
    occupation: '',
    ethnicity: '',
    disability: '',
  });
  assert.deepEqual(validatePatientMinistryFields({
    eps_code: 'EPS037',
    residence_municipality_code: '05001',
    occupation: 'Odontóloga',
    ethnicity: 'indigena',
    disability: 'visual',
  }), {
    eps_code: '',
    residence_municipality_code: '',
    occupation: '',
    ethnicity: '',
    disability: '',
  });
  assert.ok(validatePatientMinistryFields({
    eps_code: 'EPS-37',
    residence_municipality_code: '5001',
    occupation: 'x'.repeat(101),
    ethnicity: 'otro',
    disability: 'otra',
  }).eps_code);
  assert.ok(validatePatientMinistryFields({ residence_municipality_code: '123456' }).residence_municipality_code);
});

test('valida REPS y número de sede opcionales', () => {
  assert.deepEqual(validateClinicRepsFields({}), { reps_code: '', reps_site_number: '' });
  assert.deepEqual(validateClinicRepsFields({ reps_code: '1234567890', reps_site_number: '01' }), {
    reps_code: '',
    reps_site_number: '',
  });
  assert.ok(validateClinicRepsFields({ reps_code: '123456789', reps_site_number: '1' }).reps_code);
  assert.ok(validateClinicRepsFields({ reps_code: '123456789', reps_site_number: '1' }).reps_site_number);
});
