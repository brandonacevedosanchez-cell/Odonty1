import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotals,
  formatCop,
  formatDateKey,
  invoiceActionAvailability,
  moneyFromCents,
  moneyText,
  requestIfAllowed,
  validateExpenseDraft,
  validateInvoiceDraft,
  validateInvoicePayment,
  validateVoidReason,
  todayInBogota,
} from '../src/modules/facturacion/billingUtils.js';
import { FIELD_LIMITS } from '../src/constants/fieldLimits.js';
import { CLINICAL_MODULES, moduleHasPermission } from '../src/routes/navigation.js';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '../src/utils/permissions.js';
import { getPatientStatement, listExpenses, listInvoices } from '../src/services/billingService.js';
import { getFinanceSummary } from '../src/services/reportsService.js';

const validItem = { description: 'Consulta general', quantity: '1', unit_price: '120000' };

test('formats COP and normalizes money to two decimal places without Number conversion', () => {
  assert.equal(formatCop('150000.00'), '$ 150.000,00');
  assert.equal(formatCop(null), '—');
  assert.equal(moneyText('120000'), '120000.00');
  assert.equal(moneyText('12,5'), '12.50');
  assert.equal(moneyText('12.345'), null);
  assert.equal(moneyFromCents(120005n), '1200.05');
  assert.equal(formatDateKey('2026-12-03'), '03/12/2026');
  assert.equal(todayInBogota(new Date('2026-12-03T02:00:00.000Z')), '2026-12-02');
});

test('billing limits match the current API contract', () => {
  assert.deepEqual([
    FIELD_LIMITS.invoiceFooter.max,
    FIELD_LIMITS.invoiceSearch.max,
    FIELD_LIMITS.invoiceItems.min,
    FIELD_LIMITS.invoiceItems.max,
    FIELD_LIMITS.invoiceItemDescription.min,
    FIELD_LIMITS.invoiceItemDescription.max,
    FIELD_LIMITS.invoiceItemQuantity.min,
    FIELD_LIMITS.invoiceItemQuantity.max,
    FIELD_LIMITS.invoiceNotes.max,
    FIELD_LIMITS.paymentReference.max,
    FIELD_LIMITS.paymentNotes.max,
    FIELD_LIMITS.expenseDescription.min,
    FIELD_LIMITS.expenseDescription.max,
    FIELD_LIMITS.expenseSupplier.max,
    FIELD_LIMITS.expenseSupplierInvoice.max,
  ], [1000, 50, 1, 50, 3, 300, 1, 1000, 1000, 100, 500, 3, 300, 150, 60]);
});

test('calculates invoice subtotal and total exactly and rejects discounts above subtotal', () => {
  assert.deepEqual(calculateInvoiceTotals([
    { ...validItem, quantity: '2' },
    { description: 'Control', quantity: '1', unit_price: '5000.25' },
  ], '1000'), {
    valid: true,
    subtotal: '245000.25',
    discount: '1000.00',
    total: '244000.25',
  });
  assert.equal(calculateInvoiceTotals([validItem], '120000.01').valid, false);
});

test('validates invoice item counts, descriptions, quantities, discount, notes, and due dates', () => {
  assert.deepEqual(validateInvoiceDraft({
    patient_id: 3,
    items: [validItem],
    discount: '0',
    due_date: '',
    notes: '',
  }, '2026-12-03'), {});

  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: [],
    discount: '0',
  }).items);
  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: [{ description: 'AB', quantity: '1001', unit_price: '0' }],
    discount: '0',
    due_date: '2026-12-02',
    notes: 'x'.repeat(FIELD_LIMITS.invoiceNotes.max + 1),
  }, '2026-12-03')['items.0.description']);
  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: [{ description: 'Consulta', cups_code: '123456', quantity: '1', unit_price: '0' }],
    discount: '0',
    due_date: '',
    notes: '',
  }).items === undefined);
  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: [{ description: 'AB', cups_code: '123456', quantity: '1', unit_price: '0' }],
    discount: '0',
    due_date: '',
    notes: '',
  })['items.0.description']);
  assert.equal(validateInvoiceDraft({
    patient_id: 3,
    items: Array.from({ length: 50 }, () => validItem),
    discount: '0',
  }).items, undefined);
  assert.equal(validateInvoiceDraft({
    patient_id: 3,
    items: [{ ...validItem, description: 'D'.repeat(300), quantity: '1000' }],
    discount: '0',
  })['items.0.description'], undefined);
  assert.equal(validateInvoiceDraft({
    patient_id: 3,
    items: [{ ...validItem, quantity: '1000' }],
    discount: '0',
  })['items.0.quantity'], undefined);
  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: [{ ...validItem, description: 'D'.repeat(301) }],
    discount: '0',
  })['items.0.description']);
  const invalid = validateInvoiceDraft({
    patient_id: 3,
    items: [{ ...validItem, quantity: '1001' }],
    discount: '120120000.01',
    due_date: '2026-12-02',
  }, '2026-12-03');
  assert.ok(invalid['items.0.quantity']);
  assert.ok(invalid.discount);
  assert.ok(invalid.due_date);
  assert.ok(validateInvoiceDraft({
    patient_id: 3,
    items: Array.from({ length: 51 }, () => validItem),
    discount: '0',
  }).items);
});

test('validates payment balance, method, dates and bounded void reasons', () => {
  assert.deepEqual(validateInvoicePayment({
    amount: '40000.00',
    method: 'transferencia',
    paid_on: '2026-12-03',
    reference: '',
    notes: '',
  }, '40000.00', '2026-12-03'), {});
  assert.ok(validateInvoicePayment({ amount: '0', method: 'otro' }, '40000').amount);
  assert.ok(validateInvoicePayment({ amount: '40000.01', method: 'otro' }, '40000').amount);
  assert.ok(validateInvoicePayment({ amount: '10', method: 'otro', paid_on: '2026-12-04' }, '100', '2026-12-03').paid_on);
  assert.ok(validateInvoicePayment({ amount: '10', method: 'otro', reference: 'R'.repeat(101) }, '100').reference);
  assert.ok(validateInvoicePayment({ amount: '10', method: 'otro', notes: 'N'.repeat(501) }, '100').notes);
  assert.ok(validateVoidReason('abc'));
  assert.equal(validateVoidReason('Motivo válido'), '');
  assert.equal(validateVoidReason('12345'), '');
  assert.ok(validateVoidReason('x'.repeat(FIELD_LIMITS.invoiceVoidReason.max + 1)));
});

test('validates expense fields, positive amount, and non-future expense/payment dates', () => {
  const valid = {
    expense_date: '2026-12-02',
    category: 'materiales',
    description: 'Resinas y adhesivo',
    amount: '350000',
    supplier: '',
    supplier_invoice: '',
    paid: true,
    payment_method: 'transferencia',
    paid_on: '2026-12-03',
  };
  assert.deepEqual(validateExpenseDraft(valid, '2026-12-03'), {});
  assert.ok(validateExpenseDraft({ ...valid, expense_date: '2026-12-04' }, '2026-12-03').expense_date);
  assert.ok(validateExpenseDraft({ ...valid, paid_on: '2026-12-04' }, '2026-12-03').paid_on);
  assert.ok(validateExpenseDraft({ ...valid, amount: '0' }, '2026-12-03').amount);
  assert.ok(validateExpenseDraft({ ...valid, paid: true, payment_method: '' }, '2026-12-03').payment_method);
  assert.ok(validateExpenseDraft({ ...valid, supplier: 'S'.repeat(151) }, '2026-12-03').supplier);
  assert.ok(validateExpenseDraft({ ...valid, supplier_invoice: 'F'.repeat(61) }, '2026-12-03').supplier_invoice);
  assert.ok(validateExpenseDraft({ ...valid, description: 'D'.repeat(301) }, '2026-12-03').description);
});

test('invoice actions are gated by permissions and payment status', () => {
  const access = { view: true, audit: true, create: true, void: true };
  assert.deepEqual(invoiceActionAvailability({ status: 'pendiente', balance: '100.00', payments: [] }, access), {
    canDownload: true, canAudit: true, canPay: true, canVoid: true,
  });
  assert.equal(invoiceActionAvailability({ status: 'parcial', balance: '20.00', payments: [{}] }, access).canPay, true);
  assert.equal(invoiceActionAvailability({ status: 'parcial', balance: '20.00', payments: [{}] }, access).canVoid, false);
  assert.equal(invoiceActionAvailability({ status: 'pagada', balance: '0.00', payments: [{}] }, access).canPay, false);
  assert.equal(invoiceActionAvailability({ status: 'anulada', balance: '0.00', payments: [] }, access).canVoid, false);
  assert.deepEqual(invoiceActionAvailability({ status: 'pendiente', balance: '10.00', payments: [] }), {
    canDownload: false, canAudit: false, canPay: false, canVoid: false,
  });
});

test('permission guards do not invoke invoice, expense, or report loaders without permission', async () => {
  let endpointCalls = 0;
  const invoiceLoader = () => { endpointCalls += 1; return listInvoices(); };
  const statementLoader = () => { endpointCalls += 1; return getPatientStatement(12); };
  const expenseLoader = () => { endpointCalls += 1; return listExpenses(); };
  const reportLoader = () => { endpointCalls += 1; return getFinanceSummary(); };
  await requestIfAllowed(false, invoiceLoader);
  await requestIfAllowed(false, statementLoader);
  await requestIfAllowed(false, expenseLoader);
  await requestIfAllowed(false, reportLoader);
  assert.equal(endpointCalls, 0);
  await requestIfAllowed(true, async () => { endpointCalls += 1; });
  assert.equal(endpointCalls, 1);
});

test('odontologist does not see facturación, and permitted billing roles can access its menu', () => {
  const billingModule = CLINICAL_MODULES.find((module) => module.id === 'facturacion');
  assert.equal(moduleHasPermission(billingModule, ROLE_PERMISSIONS[ROLES.ODONTOLOGO]), false);
  assert.equal(moduleHasPermission(billingModule, [PERMISSIONS.BILLING_VIEW]), true);
  assert.equal(moduleHasPermission(billingModule, [PERMISSIONS.EXPENSES_MANAGE]), true);
  assert.equal(moduleHasPermission(billingModule, [PERMISSIONS.REPORTS_VIEW]), true);
});
