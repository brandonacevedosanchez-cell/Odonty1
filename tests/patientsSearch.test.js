import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPatientsSearchPath, readPatientsQuery } from '../src/utils/patientsSearch.js';

test('arma la ruta de pacientes con el parámetro q codificado', () => {
  assert.equal(buildPatientsSearchPath('Ana Pérez'), '/pacientes?q=Ana+P%C3%A9rez');
  assert.equal(buildPatientsSearchPath('  Luis & Ana  '), '/pacientes?q=Luis+%26+Ana');
  assert.equal(buildPatientsSearchPath(''), '/pacientes');
  assert.equal(buildPatientsSearchPath(), '/pacientes');
});

test('lee q de la URL y conserva el comportamiento sin parámetro', () => {
  assert.equal(readPatientsQuery(''), '');
  assert.equal(readPatientsQuery('?q=Ana+Mar%C3%ADa'), 'Ana María');
  assert.equal(readPatientsQuery('?documento=123'), '');
  assert.equal(readPatientsQuery(new URLSearchParams({ q: '  Ana  ' })), 'Ana');
  assert.equal(readPatientsQuery(undefined), '');
});
