import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  getFormErrorMessage,
  parseValidationErrors,
  stripValueError,
} from '../src/utils/errors.js';

test('quita el prefijo "Value error,"', () => {
  assert.equal(stripValueError('Value error, El telefono debe tener 10 digitos numericos'), 'El telefono debe tener 10 digitos numericos');
});

test('422: errores por campo desde loc y sin prefijo', () => {
  const detail = [{ type: 'value_error', loc: ['body', 'phone_number'], msg: 'Value error, El telefono debe tener 10 digitos numericos' }];
  const { fieldErrors } = parseValidationErrors(detail);
  assert.deepEqual(fieldErrors, { phone_number: 'El telefono debe tener 10 digitos numericos' });
  const err = new ApiError({ status: 422, detail });
  assert.equal(err.fieldErrors.phone_number, 'El telefono debe tener 10 digitos numericos');
  assert.ok(!err.message.includes('Value error'));
});

test('403 con detail objeto: expone code y message', () => {
  const err = new ApiError({ status: 403, detail: { code: 'PASSWORD_CHANGE_REQUIRED', message: 'Debes cambiar tu contraseña' } });
  assert.equal(err.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(err.message, 'Debes cambiar tu contraseña');
});

test('500 no muestra detalles internos', () => {
  const err = new ApiError({ status: 500, detail: 'Traceback: secreto interno' });
  assert.ok(!err.message.includes('Traceback'));
});

test('502 muestra el detail legible del servicio externo', () => {
  const err = new ApiError({ status: 502, detail: 'Falló la subida de documentos. Reintenta.' });
  assert.equal(err.message, 'Falló la subida de documentos. Reintenta.');
});

test('400 y 409 de pacientes se asocian al campo correspondiente', () => {
  const emptyField = new ApiError({ status: 400, detail: 'El campo birth_date no puede quedar vacio' });
  const duplicate = new ApiError({
    status: 409,
    detail: 'Ya existe un paciente con ese documento en esta clinica (id=42)',
  });

  assert.deepEqual(emptyField.fieldErrors, { birth_date: 'El campo birth_date no puede quedar vacio' });
  assert.deepEqual(duplicate.fieldErrors, {
    document_number: 'Ya existe un paciente con ese documento en esta clinica (id=42)',
  });
});

test('400 y 422 de cups_code se asocian al campo CUPS', () => {
  const invalid = new ApiError({ status: 400, detail: 'cups_code invalido o no vigente: 999999' });
  const required = new ApiError({
    status: 422,
    detail: 'cups_code es obligatorio cuando se registra un procedimiento',
  });
  const onlyProcedure = new ApiError({
    status: 422,
    detail: 'cups_code solo aplica cuando se registra un procedimiento (procedure_code)',
  });

  assert.match(invalid.fieldErrors.cups_code, /no es válido o no está vigente/i);
  assert.match(required.fieldErrors.cups_code, /Selecciona el código CUPS/i);
  assert.match(onlyProcedure.fieldErrors.cups_code, /solo aplica/i);
});

test('mensajes por defecto en español para 409, 423 y red', () => {
  assert.match(new ApiError({ status: 409 }).message, /conflicto|existe/i);
  assert.match(new ApiError({ status: 423 }).message, /bloqueada/);
  assert.equal(new ApiError({ status: 0 }).isNetwork, true);
});

test('detail de texto se muestra tal cual en 401', () => {
  assert.equal(new ApiError({ status: 401, detail: 'Credenciales invalidas' }).message, 'Credenciales invalidas');
});

test('detail textual 400 se conserva literalmente en el formulario', () => {
  const detail = ' Value error, La cita aún no ha empezado. ';
  const error = new ApiError({ status: 400, detail });
  assert.equal(getFormErrorMessage(error), detail);
});
