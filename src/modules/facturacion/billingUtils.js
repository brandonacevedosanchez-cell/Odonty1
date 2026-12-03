import { FIELD_LIMITS } from '../../constants/fieldLimits.js';

export const PAYMENT_METHODS = Object.freeze([
  'efectivo',
  'transferencia',
  'tarjeta',
  'nequi',
  'daviplata',
  'otro',
]);

export const EXPENSE_CATEGORIES = Object.freeze([
  'materiales',
  'laboratorio',
  'nomina',
  'arriendo',
  'servicios',
  'equipos',
  'impuestos',
  'otros',
]);

const copNumberFormatter = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCop(value) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  return Number.isFinite(amount) ? `$ ${copNumberFormatter.format(amount)}` : '—';
}

export function todayInBogota(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatDateKey(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
}

export function moneyToCents(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  const match = text.match(/^(\d+)(?:\.(\d{0,2}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0') || '0');
}

export function moneyText(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  const match = text.match(/^(\d+)(?:\.(\d{0,2}))?$/);
  if (!match) return null;
  return `${match[1]}.${(match[2] ?? '').padEnd(2, '0')}`;
}

export function isMoneyInputLexicallyValid(value) {
  return /^\d*(?:\.\d{0,2})?$/.test(String(value ?? '').replace(',', '.'));
}

function exceedsMoneyInputLimit(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  const integer = text.split('.', 1)[0];
  return text.length > FIELD_LIMITS.moneyAmount.max
    || integer.length > FIELD_LIMITS.moneyAmount.maxIntegerDigits;
}

function centsText(value) {
  const whole = value / 100n;
  const cents = String(value % 100n).padStart(2, '0');
  return `${whole}.${cents}`;
}

export function moneyFromCents(value) {
  const cents = typeof value === 'bigint' ? value : BigInt(value);
  const sign = cents < 0n ? '-' : '';
  const absolute = cents < 0n ? -cents : cents;
  return `${sign}${centsText(absolute)}`;
}

export function calculateInvoiceTotals(items = [], discount = '0.00') {
  let subtotalCents = 0n;
  for (const item of items) {
    const unitCents = moneyToCents(item?.unit_price);
    const quantity = Number(item?.quantity);
    if (unitCents === null || !Number.isInteger(quantity) || quantity < 1) {
      return { valid: false, subtotal: null, discount: null, total: null };
    }
    subtotalCents += unitCents * BigInt(quantity);
  }
  const discountCents = moneyToCents(discount);
  if (discountCents === null || discountCents > subtotalCents) {
    return {
      valid: false,
      subtotal: centsText(subtotalCents),
      discount: discountCents === null ? null : centsText(discountCents),
      total: null,
    };
  }
  return {
    valid: true,
    subtotal: centsText(subtotalCents),
    discount: centsText(discountCents),
    total: centsText(subtotalCents - discountCents),
  };
}

export function validateInvoiceDraft(values, today = todayInBogota()) {
  const errors = {};
  const items = Array.isArray(values?.items) ? values.items : [];
  if (!values?.patient_id) errors.patient_id = 'Selecciona un paciente.';
  if (items.length < FIELD_LIMITS.invoiceItems.min || items.length > FIELD_LIMITS.invoiceItems.max) {
    errors.items = `Agrega entre ${FIELD_LIMITS.invoiceItems.min} y ${FIELD_LIMITS.invoiceItems.max} ítems.`;
  }

  items.forEach((item, index) => {
    const prefix = `items.${index}`;
    const description = String(item?.description ?? '').trim();
    const cupsCode = String(item?.cups_code ?? '').trim();
    if (!cupsCode && description.length < FIELD_LIMITS.invoiceItemDescription.min) {
      errors[`${prefix}.description`] = 'Escribe al menos 3 caracteres o selecciona un código CUPS.';
    } else if (description && description.length < FIELD_LIMITS.invoiceItemDescription.min) {
      errors[`${prefix}.description`] = `La descripción debe tener al menos ${FIELD_LIMITS.invoiceItemDescription.min} caracteres.`;
    } else if (description.length > FIELD_LIMITS.invoiceItemDescription.max) {
      errors[`${prefix}.description`] = `Máximo ${FIELD_LIMITS.invoiceItemDescription.max} caracteres.`;
    }

    const quantityText = String(item?.quantity ?? '');
    const quantity = Number(quantityText);
    if (!/^\d+$/.test(quantityText)
      || !Number.isInteger(quantity)
      || quantity < FIELD_LIMITS.invoiceItemQuantity.min
      || quantity > FIELD_LIMITS.invoiceItemQuantity.max) {
      errors[`${prefix}.quantity`] = 'La cantidad debe ser un entero entre 1 y 1000.';
    }
    if (moneyToCents(item?.unit_price) === null || exceedsMoneyInputLimit(item?.unit_price)) {
      errors[`${prefix}.unit_price`] = 'Ingresa un precio igual o mayor que $ 0, con máximo 2 decimales.';
    }
  });

  const totals = calculateInvoiceTotals(items, values?.discount ?? '0.00');
  if (moneyToCents(values?.discount ?? '0.00') === null || exceedsMoneyInputLimit(values?.discount ?? '0.00')) {
    errors.discount = 'Ingresa un descuento válido con máximo 2 decimales.';
  } else if (totals.subtotal !== null && totals.total === null) {
    errors.discount = 'El descuento no puede superar el subtotal.';
  }
  if (values?.due_date && values.due_date < today) {
    errors.due_date = 'El vencimiento no puede ser anterior a hoy.';
  }
  if (String(values?.notes ?? '').length > FIELD_LIMITS.invoiceNotes.max) {
    errors.notes = `Máximo ${FIELD_LIMITS.invoiceNotes.max} caracteres.`;
  }
  return errors;
}

export function validateVoidReason(reason, fieldLimit = FIELD_LIMITS.invoiceVoidReason) {
  const value = String(reason ?? '').trim();
  if (value.length < fieldLimit.min) return `El motivo debe tener al menos ${fieldLimit.min} caracteres.`;
  if (value.length > fieldLimit.max) return `El motivo debe tener máximo ${fieldLimit.max} caracteres.`;
  return '';
}

export function validateInvoicePayment(values, balance, today = todayInBogota()) {
  const errors = {};
  const amount = moneyToCents(values?.amount);
  const available = moneyToCents(balance);
  if (amount === null || amount <= 0n || exceedsMoneyInputLimit(values?.amount)) {
    errors.amount = `El pago debe ser mayor que $ 0, tener máximo 2 decimales y no superar ${FIELD_LIMITS.moneyAmount.maxIntegerDigits} dígitos enteros.`;
  }
  else if (available === null || amount > available) errors.amount = 'El pago no puede superar el saldo pendiente.';
  if (!PAYMENT_METHODS.includes(values?.method)) errors.method = 'Selecciona un método de pago.';
  if (values?.paid_on && values.paid_on > today) errors.paid_on = 'La fecha de pago no puede ser futura.';
  if (String(values?.reference ?? '').length > FIELD_LIMITS.paymentReference.max) {
    errors.reference = `Máximo ${FIELD_LIMITS.paymentReference.max} caracteres.`;
  }
  if (String(values?.notes ?? '').length > FIELD_LIMITS.paymentNotes.max) {
    errors.notes = `Máximo ${FIELD_LIMITS.paymentNotes.max} caracteres.`;
  }
  return errors;
}

export function validateExpenseDraft(values, today = todayInBogota()) {
  const errors = {};
  if (!values?.expense_date) errors.expense_date = 'Selecciona la fecha del gasto.';
  else if (values.expense_date > today) errors.expense_date = 'La fecha del gasto no puede ser futura.';
  if (!EXPENSE_CATEGORIES.includes(values?.category)) errors.category = 'Selecciona una categoría.';
  const description = String(values?.description ?? '').trim();
  if (description.length < FIELD_LIMITS.expenseDescription.min) {
    errors.description = `La descripción debe tener al menos ${FIELD_LIMITS.expenseDescription.min} caracteres.`;
  } else if (description.length > FIELD_LIMITS.expenseDescription.max) {
    errors.description = `Máximo ${FIELD_LIMITS.expenseDescription.max} caracteres.`;
  }
  const amount = moneyToCents(values?.amount);
  if (amount === null || amount <= 0n || exceedsMoneyInputLimit(values?.amount)) {
    errors.amount = `El monto debe ser mayor que $ 0, tener máximo 2 decimales y no superar ${FIELD_LIMITS.moneyAmount.maxIntegerDigits} dígitos enteros.`;
  }
  if (String(values?.supplier ?? '').length > FIELD_LIMITS.expenseSupplier.max) {
    errors.supplier = `Máximo ${FIELD_LIMITS.expenseSupplier.max} caracteres.`;
  }
  if (String(values?.supplier_invoice ?? '').length > FIELD_LIMITS.expenseSupplierInvoice.max) {
    errors.supplier_invoice = `Máximo ${FIELD_LIMITS.expenseSupplierInvoice.max} caracteres.`;
  }
  if (values?.paid) {
    if (!PAYMENT_METHODS.includes(values?.payment_method)) errors.payment_method = 'Selecciona un método de pago.';
    if (values?.paid_on && values.paid_on > today) errors.paid_on = 'La fecha de pago no puede ser futura.';
  }
  return errors;
}

export function invoiceActionAvailability(invoice, access = {}) {
  const hasNoPayments = !Array.isArray(invoice?.payments) || invoice.payments.length === 0;
  return {
    canDownload: Boolean(access.view),
    canAudit: Boolean(access.audit),
    canPay: Boolean(access.create)
      && ['pendiente', 'parcial'].includes(invoice?.status)
      && (moneyToCents(invoice?.balance) ?? 0n) > 0n,
    canVoid: Boolean(access.void)
      && invoice?.status === 'pendiente'
      && hasNoPayments,
  };
}

export function requestIfAllowed(allowed, callback) {
  return allowed ? callback() : Promise.resolve(null);
}
