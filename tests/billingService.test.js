import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  addPayment,
  createExpense,
  createInvoice,
  getBillingSettings,
  getExpense,
  getInvoice,
  getInvoicePdf,
  getPatientStatement,
  listExpenses,
  listInvoices,
  payExpense,
  updateBillingSettings,
  voidExpense,
  voidInvoice,
} from '../src/services/billingService.js';

const originalFetch = globalThis.fetch;
let calls;

function mockFetch(handler = () => new Response(JSON.stringify({ ok: true }), { status: 200 })) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    const parsed = new URL(url);
    const call = {
      path: parsed.pathname,
      query: parsed.searchParams,
      method: init.method,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return handler(call);
  };
}

beforeEach(() => mockFetch());
afterEach(() => { globalThis.fetch = originalFetch; });

test('listInvoices maps all filters, pagination, and X-Total-Count through apiClient', async () => {
  mockFetch(() => new Response(JSON.stringify([{ id: 8 }]), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'X-Total-Count': '121' },
  }));
  const result = await listInvoices({
    q: 'FAC 8',
    status: 'parcial',
    overdue: true,
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    patient_id: 12,
    limit: 500,
    offset: 25,
  });

  assert.equal(calls[0].path, '/invoices');
  assert.deepEqual(Object.fromEntries(calls[0].query), {
    q: 'FAC 8',
    status: 'parcial',
    overdue: 'true',
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    patient_id: '12',
    limit: '200',
    offset: '25',
  });
  assert.deepEqual(result, { data: [{ id: 8 }], total: 121 });
});

test('invoice detail, create, payment, void, PDF filename, and patient statement use contract routes', async () => {
  mockFetch((call) => {
    if (call.path.endsWith('/pdf')) {
      return new Response('PDF bytes', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="FAC-0012.pdf"' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });

  await getInvoice(12);
  await createInvoice({
    patient_id: 2,
    appointment_id: '',
    notes: undefined,
    items: [],
    status: 'pagada',
    number: 'FAC-FAKE',
  });
  await addPayment(12, { amount: '80000.00', method: 'nequi' });
  await voidInvoice(12, 'Error de registro');
  const pdf = await getInvoicePdf(12);
  await getPatientStatement(2);

  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/invoices/12', 'GET'],
    ['/invoices', 'POST'],
    ['/invoices/12/payments', 'POST'],
    ['/invoices/12/void', 'POST'],
    ['/invoices/12/pdf', 'GET'],
    ['/invoices/patients/2/statement', 'GET'],
  ]);
  assert.deepEqual(calls[1].body, { patient_id: 2, items: [] });
  assert.equal(pdf.filename, 'FAC-0012.pdf');
  assert.equal(await pdf.blob.text(), 'PDF bytes');
});

test('PDF name falls back to FAC-xxxx.pdf when Content-Disposition is missing', async () => {
  mockFetch(() => new Response('PDF', { status: 200, headers: { 'Content-Type': 'application/pdf' } }));
  const pdf = await getInvoicePdf(7);
  assert.equal(pdf.filename, 'FAC-0007.pdf');
});

test('expense service uses contract routes, filtered pagination, and removes empty optional body fields', async () => {
  const result = await listExpenses({
    status: 'pendiente',
    category: 'materiales',
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    limit: 25,
    offset: 50,
  });
  await getExpense(9);
  await createExpense({ amount: '350000.00', supplier: '', due_date: undefined });
  await payExpense(9, { payment_method: 'efectivo', paid_on: '' });
  await voidExpense(9, 'Compra duplicada');

  assert.equal(result.total, null);
  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/expenses', 'GET'],
    ['/expenses/9', 'GET'],
    ['/expenses', 'POST'],
    ['/expenses/9/pay', 'POST'],
    ['/expenses/9/void', 'POST'],
  ]);
  assert.deepEqual(Object.fromEntries(calls[0].query), {
    status: 'pendiente',
    category: 'materiales',
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    limit: '25',
    offset: '50',
  });
  assert.deepEqual(calls[2].body, { amount: '350000.00' });
  assert.deepEqual(calls[3].body, { payment_method: 'efectivo' });
});

test('billing settings retain existing GET and PATCH contracts', async () => {
  await getBillingSettings();
  await updateBillingSettings({ invoice_prefix: 'FAC', footer_text: 'Clínica' });
  assert.deepEqual(calls.map(({ path, method }) => [path, method]), [
    ['/billing/settings', 'GET'],
    ['/billing/settings', 'PATCH'],
  ]);
  assert.deepEqual(calls[1].body, { invoice_prefix: 'FAC', footer_text: 'Clínica' });
});
