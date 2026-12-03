import {
  buildQuery,
  request,
  requestBlobWithMeta,
  requestPaginated,
} from './apiClient.js';

const clampLimit = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? Math.min(200, Math.max(1, Math.trunc(parsed)))
    : 50;
};
const clampOffset = (value) => Math.max(0, Math.trunc(Number(value) || 0));
const clean = (payload) => Object.fromEntries(
  Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== ''),
);
const pick = (payload, fields) => clean(Object.fromEntries(
  fields.filter((field) => Object.hasOwn(payload ?? {}, field)).map((field) => [field, payload[field]]),
));

function invoiceFilename(disposition, invoiceId) {
  const encoded = String(disposition ?? '').match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  const quoted = String(disposition ?? '').match(/filename\s*=\s*"?([^";]+)"?/i);
  const raw = encoded
    ? decodeURIComponent(encoded[1].trim())
    : quoted?.[1]?.trim();
  const safe = raw?.replace(/[\\/]/g, '').trim();
  return safe || `FAC-${String(invoiceId).padStart(4, '0')}.pdf`;
}

/** GET /invoices (billing.view); total viene de X-Total-Count. */
export const listInvoices = ({
  q,
  status,
  overdue,
  from_date,
  to_date,
  patient_id,
  limit = 50,
  offset = 0,
  signal,
} = {}) => requestPaginated(`/invoices${buildQuery({
  q,
  status,
  overdue: overdue ? true : undefined,
  from_date,
  to_date,
  patient_id,
  limit: clampLimit(limit),
  offset: clampOffset(offset),
})}`, { signal });

/** GET /invoices/{id} (billing.view). */
export const getInvoice = (invoiceId, { signal } = {}) =>
  request(`/invoices/${encodeURIComponent(invoiceId)}`, { signal });

/** POST /invoices (billing.create). */
export const createInvoice = (body) =>
  request('/invoices', {
    method: 'POST',
    body: pick(body, ['patient_id', 'appointment_id', 'items', 'discount', 'due_date', 'notes']),
  });

/** POST /invoices/{id}/payments (billing.create). */
export const addPayment = (invoiceId, body) =>
  request(`/invoices/${encodeURIComponent(invoiceId)}/payments`, {
    method: 'POST',
    body: pick(body, ['amount', 'method', 'paid_on', 'reference', 'notes']),
  });

/** POST /invoices/{id}/void (billing.void). */
export const voidInvoice = (invoiceId, reason) =>
  request(`/invoices/${encodeURIComponent(invoiceId)}/void`, {
    method: 'POST',
    body: { reason },
  });

/** GET /invoices/{id}/pdf (billing.view). */
export async function getInvoicePdf(invoiceId) {
  const response = await requestBlobWithMeta(`/invoices/${encodeURIComponent(invoiceId)}/pdf`);
  return {
    blob: response.data,
    filename: invoiceFilename(response.headers?.get?.('Content-Disposition'), invoiceId),
  };
}

/** GET /invoices/patients/{id}/statement (billing.view). */
export const getPatientStatement = (patientId, { signal } = {}) =>
  request(`/invoices/patients/${encodeURIComponent(patientId)}/statement`, { signal });

/** GET /expenses (expenses.manage); total viene de X-Total-Count. */
export const listExpenses = ({
  status,
  category,
  from_date,
  to_date,
  limit = 50,
  offset = 0,
  signal,
} = {}) => requestPaginated(`/expenses${buildQuery({
  status,
  category,
  from_date,
  to_date,
  limit: clampLimit(limit),
  offset: clampOffset(offset),
})}`, { signal });

/** GET /expenses/{id} (expenses.manage). */
export const getExpense = (expenseId, { signal } = {}) =>
  request(`/expenses/${encodeURIComponent(expenseId)}`, { signal });

/** POST /expenses (expenses.manage). */
export const createExpense = (body) =>
  request('/expenses', {
    method: 'POST',
    body: pick(body, [
      'expense_date',
      'category',
      'description',
      'amount',
      'supplier',
      'supplier_invoice',
      'paid',
      'payment_method',
      'paid_on',
      'due_date',
    ]),
  });

/** POST /expenses/{id}/pay (expenses.manage). */
export const payExpense = (expenseId, body) =>
  request(`/expenses/${encodeURIComponent(expenseId)}/pay`, {
    method: 'POST',
    body: pick(body, ['payment_method', 'paid_on']),
  });

/** POST /expenses/{id}/void (expenses.manage). */
export const voidExpense = (expenseId, reason) =>
  request(`/expenses/${encodeURIComponent(expenseId)}/void`, {
    method: 'POST',
    body: { reason },
  });

/**
 * GET /billing/settings (billing.view).
 * @typedef {Object} BillingSettingsOut
 * @property {string} invoice_prefix
 * @property {number} next_number
 * @property {number} payment_terms_days
 * @property {string} footer_text
 */
export const getBillingSettings = () => request('/billing/settings');

/** PATCH /billing/settings (billing.settings). */
export const updateBillingSettings = (payload) =>
  request('/billing/settings', {
    method: 'PATCH',
    body: Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== undefined && value !== null),
    ),
  });
