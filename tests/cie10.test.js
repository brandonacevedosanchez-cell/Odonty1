import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cie10Label,
  isCie10QueryReady,
  isValidCie10Code,
  moveOptionIndex,
  normalizeCie10Code,
  normalizeCie10Query,
} from '../src/utils/cie10.js';

test('normaliza códigos CIE-10 con o sin punto', () => {
  assert.equal(normalizeCie10Code(' K02.1 '), 'K021');
  assert.equal(normalizeCie10Code('k021'), 'K021');
  assert.equal(normalizeCie10Code('K02-1'), 'K021');
  assert.equal(normalizeCie10Code('K02?1'), 'K02?1');
  assert.equal(normalizeCie10Code(null), '');
});

test('valida el formato de una letra y tres dígitos', () => {
  assert.equal(isValidCie10Code('K021'), true);
  assert.equal(isValidCie10Code('K02.1'), true);
  assert.equal(isValidCie10Code('k02.1'), true);
  assert.equal(isValidCie10Code('K02'), false);
  assert.equal(isValidCie10Code('021'), false);
  assert.equal(isValidCie10Code('K02?1'), false);
  assert.equal(isValidCie10Code('K0211'), false);
  assert.equal(isValidCie10Code(''), false);
});

test('la búsqueda exige dos caracteres y limita el texto a 100 caracteres', () => {
  assert.equal(isCie10QueryReady('a'), false);
  assert.equal(isCie10QueryReady(' k0 '), true);
  assert.equal(normalizeCie10Query('  caries  '), 'caries');
  assert.equal(normalizeCie10Query('x'.repeat(150)).length, 100);
});

test('etiqueta de opción: código · nombre', () => {
  assert.equal(cie10Label({ code: 'K021', name: 'CARIES DE LA DENTINA' }), 'K021 · CARIES DE LA DENTINA');
  assert.equal(cie10Label({ code: 'K021' }), 'K021');
  assert.equal(cie10Label(null), '');
});

test('navegación por teclado del autocompletado', () => {
  assert.equal(moveOptionIndex(-1, 3, 1), 0);
  assert.equal(moveOptionIndex(-1, 3, -1), 2);
  assert.equal(moveOptionIndex(0, 3, 1), 1);
  assert.equal(moveOptionIndex(2, 3, 1), 2);
  assert.equal(moveOptionIndex(0, 3, -1), 0);
  assert.equal(moveOptionIndex(-1, 0, 1), -1);
});
