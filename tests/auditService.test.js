import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_MAX_LIMIT,
  AUDIT_PAGE_SIZE,
  buildAuditQuery,
} from '../src/services/auditService.js';

test('la consulta de auditoría usa paginación por defecto', () => {
  assert.equal(buildAuditQuery(), `?limit=${AUDIT_PAGE_SIZE}&offset=0`);
  assert.equal(buildAuditQuery({ limit: 0, offset: -5 }), '?limit=1&offset=0');
  assert.equal(buildAuditQuery({ limit: 999, offset: 2.9 }), `?limit=${AUDIT_MAX_LIMIT}&offset=2`);
});

test('combina todos los filtros y omite los vacíos', () => {
  const query = buildAuditQuery({
    from_date: '2026-11-01',
    to_date: '2026-11-30',
    user_id: 12,
    category: 'Citas',
    action: 'APPOINTMENT_CANCELLED',
    entity_type: 'patient',
    entity_id: 45,
    q: 'laura',
    clinic_id: 3,
    limit: 25,
    offset: 50,
  });
  assert.equal(
    query,
    '?user_id=12&category=Citas&action=APPOINTMENT_CANCELLED&entity_type=patient'
      + '&entity_id=45&from_date=2026-11-01&to_date=2026-11-30&q=laura&clinic_id=3&limit=25&offset=50',
  );
});

test('la exportación conserva filtros pero no envía paginación', () => {
  assert.equal(
    buildAuditQuery({ category: 'Sesion', limit: 50, offset: 100 }, { pagination: false }),
    '?category=Sesion',
  );
});
