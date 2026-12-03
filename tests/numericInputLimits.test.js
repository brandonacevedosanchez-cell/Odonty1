import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateExpenseDraft,
  validateInvoiceDraft,
  validateInvoicePayment,
  isMoneyInputLexicallyValid,
} from '../src/modules/facturacion/billingUtils.js';

test('montos no aceptan letras, signos ni notación exponencial', () => {
  assert.equal(isMoneyInputLexicallyValid('120000.00'), true);
  assert.equal(isMoneyInputLexicallyValid('120000,00'), true);
  assert.equal(isMoneyInputLexicallyValid('1e3'), false);
  assert.equal(isMoneyInputLexicallyValid('+100'), false);
  assert.equal(isMoneyInputLexicallyValid('-100'), false);
});

test('facturación rechaza notación exponencial para cantidades de ítems', () => {
  const errors = validateInvoiceDraft({
    patient_id: 1,
    items: [{ description: 'Consulta', quantity: '1e2', unit_price: '1000.00' }],
    discount: '0.00',
  });

  assert.match(errors['items.0.quantity'], /entero entre 1 y 1000/);
});

test('facturación y pagos limitan montos a 12 dígitos enteros', () => {
  const largeAmount = '1234567890123.00';
  const invoiceErrors = validateInvoiceDraft({
    patient_id: 1,
    items: [{ description: 'Consulta', quantity: '1', unit_price: largeAmount }],
    discount: '0.00',
  });
  const paymentErrors = validateInvoicePayment(
    { amount: largeAmount, method: 'efectivo' },
    largeAmount,
    '2026-03-02',
  );
  const expenseErrors = validateExpenseDraft({
    expense_date: '2026-03-01',
    category: 'materiales',
    description: 'Compra clínica',
    amount: largeAmount,
    paid: false,
  }, '2026-03-02');

  assert.ok(invoiceErrors['items.0.unit_price']);
  assert.ok(paymentErrors.amount);
  assert.ok(expenseErrors.amount);
});
