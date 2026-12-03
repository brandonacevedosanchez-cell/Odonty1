import { useState } from 'react';
import { Alert, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import { createExpense, payExpense, voidExpense } from '../../services/billingService.js';
import { getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { normalizeMoneyInput } from '../../utils/validators.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import {
  EXPENSE_CATEGORIES,
  isMoneyInputLexicallyValid,
  PAYMENT_METHODS,
  formatCop,
  moneyText,
  todayInBogota,
  validateExpenseDraft,
  validateVoidReason,
} from './billingUtils.js';

function initialValues() {
  return {
    expense_date: todayInBogota(),
    category: 'materiales',
    description: '',
    amount: '',
    supplier: '',
    supplier_invoice: '',
    paid: false,
    payment_method: '',
    paid_on: '',
    due_date: '',
  };
}

export default function ExpenseModal({ mode, expense, onClose, onSaved, readOnly = false }) {
  const [values, setValues] = useState(mode === 'create'
    ? initialValues()
    : { payment_method: 'efectivo', paid_on: todayInBogota() });
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const title = mode === 'create' ? 'Nuevo gasto' : mode === 'pay' ? 'Pagar gasto' : 'Anular gasto';

  async function submit(event) {
    event.preventDefault();
    if (saving || readOnly) return;
    setFormError('');
    if (mode === 'void') {
      const reasonError = validateVoidReason(reason, FIELD_LIMITS.expenseVoidReason);
      setErrors(reasonError ? { reason: reasonError } : {});
      if (reasonError) return;
    } else if (mode === 'create') {
      const validation = validateExpenseDraft(values);
      setErrors(validation);
      if (Object.values(validation).some(Boolean)) return;
    } else {
      const validation = {};
      if (!PAYMENT_METHODS.includes(values.payment_method)) validation.payment_method = 'Selecciona un método de pago.';
      if (values.paid_on && values.paid_on > todayInBogota()) validation.paid_on = 'La fecha de pago no puede ser futura.';
      setErrors(validation);
      if (Object.values(validation).some(Boolean)) return;
    }

    setSaving(true);
    try {
      let result;
      if (mode === 'create') {
        result = await createExpense({
          expense_date: values.expense_date,
          category: values.category,
          description: values.description.trim(),
          amount: moneyText(values.amount),
          supplier: values.supplier.trim() || undefined,
          supplier_invoice: values.supplier_invoice.trim() || undefined,
          paid: Boolean(values.paid),
          payment_method: values.paid ? values.payment_method : undefined,
          paid_on: values.paid && values.paid_on ? values.paid_on : undefined,
          due_date: !values.paid && values.due_date ? values.due_date : undefined,
        });
      } else if (mode === 'pay') {
        result = await payExpense(expense.id, {
          payment_method: values.payment_method,
          paid_on: values.paid_on || undefined,
        });
      } else {
        result = await voidExpense(expense.id, reason.trim());
      }
      onSaved(result);
    } catch (failure) {
      const fieldErrors = getFieldErrors(failure);
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : getFormErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="modal billing-modal" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title">
        <header className="module-section-heading">
          <h2 className="modal__title" id="expense-modal-title">{title}</h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={saving}>Cerrar</button>
        </header>
        <form className="modal__body form" onSubmit={submit} noValidate>
          {formError && <Alert type="error">{formError}</Alert>}
          {readOnly && <Alert type="error">La suscripción está en solo lectura. No se puede completar esta acción.</Alert>}

          {mode === 'create' && (
            <div className="module-form-grid">
              <label className="field">
                <span className="field__label">Fecha del gasto *</span>
                <input className="input" type="date" max={todayInBogota()} value={values.expense_date}
                  onChange={(event) => setValues((current) => ({ ...current, expense_date: event.target.value }))} disabled={saving} />
                <FieldError error={errors.expense_date} />
              </label>
              <label className="field">
                <span className="field__label">Categoría *</span>
                <select className="input" value={values.category}
                  onChange={(event) => setValues((current) => ({ ...current, category: event.target.value }))} disabled={saving}>
                  {EXPENSE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
                <FieldError error={errors.category} />
              </label>
              <label className="field module-form-grid__wide">
                <span className="field__label">Descripción *</span>
                <input className="input" value={values.description}
                  onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))}
                  minLength={FIELD_LIMITS.expenseDescription.min} maxLength={FIELD_LIMITS.expenseDescription.max} disabled={saving} />
                <span className="field__hint">{values.description.length}/{FIELD_LIMITS.expenseDescription.max}</span>
                <FieldError error={errors.description} />
              </label>
              <label className="field">
                <span className="field__label">Monto (COP) *</span>
                <input className="input" type="text" inputMode="decimal" maxLength={FIELD_LIMITS.moneyAmount.max} value={values.amount}
                  onChange={(event) => {
                    if (isMoneyInputLexicallyValid(event.target.value)) {
                      setValues((current) => ({ ...current, amount: normalizeMoneyInput(event.target.value) }));
                    }
                  }} disabled={saving} />
                <FieldError error={errors.amount} />
              </label>
              <label className="field">
                <span className="field__label">Proveedor</span>
                <input className="input" value={values.supplier}
                  onChange={(event) => setValues((current) => ({ ...current, supplier: event.target.value }))}
                  maxLength={FIELD_LIMITS.expenseSupplier.max} disabled={saving} />
                <FieldError error={errors.supplier} />
              </label>
              <label className="field">
                <span className="field__label">Factura del proveedor</span>
                <input className="input" value={values.supplier_invoice}
                  onChange={(event) => setValues((current) => ({ ...current, supplier_invoice: event.target.value }))}
                  maxLength={FIELD_LIMITS.expenseSupplierInvoice.max} disabled={saving} />
                <FieldError error={errors.supplier_invoice} />
              </label>
              <label className="field billing-checkbox">
                <span className="field__label">¿Ya está pagado?</span>
                <input type="checkbox" checked={values.paid}
                  onChange={(event) => setValues((current) => ({
                    ...current,
                    paid: event.target.checked,
                    payment_method: event.target.checked ? current.payment_method : '',
                    paid_on: event.target.checked ? current.paid_on : '',
                    due_date: event.target.checked ? '' : current.due_date,
                  }))} disabled={saving} />
              </label>
              {values.paid ? (
                <>
                  <label className="field">
                    <span className="field__label">Método de pago *</span>
                    <select className="input" value={values.payment_method}
                      onChange={(event) => setValues((current) => ({ ...current, payment_method: event.target.value }))} disabled={saving}>
                      <option value="">Selecciona un método</option>
                      {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                    </select>
                    <FieldError error={errors.payment_method} />
                  </label>
                  <label className="field">
                    <span className="field__label">Fecha de pago (opcional)</span>
                    <input className="input" type="date" max={todayInBogota()} value={values.paid_on}
                      onChange={(event) => setValues((current) => ({ ...current, paid_on: event.target.value }))} disabled={saving} />
                    <FieldError error={errors.paid_on} />
                  </label>
                </>
              ) : (
                <label className="field">
                  <span className="field__label">Vencimiento (opcional)</span>
                  <input className="input" type="date" value={values.due_date}
                    onChange={(event) => setValues((current) => ({ ...current, due_date: event.target.value }))} disabled={saving} />
                  <FieldError error={errors.due_date} />
                </label>
              )}
            </div>
          )}

          {mode === 'pay' && (
            <>
              <p className="module-muted">Registrar pago de {expense?.description}: {formatCop(expense?.amount)}</p>
              <div className="module-form-grid">
                <label className="field">
                  <span className="field__label">Método de pago *</span>
                  <select className="input" value={values.payment_method}
                    onChange={(event) => setValues((current) => ({ ...current, payment_method: event.target.value }))} disabled={saving}>
                    {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                  </select>
                  <FieldError error={errors.payment_method} />
                </label>
                <label className="field">
                  <span className="field__label">Fecha de pago (opcional)</span>
                  <input className="input" type="date" max={todayInBogota()} value={values.paid_on}
                    onChange={(event) => setValues((current) => ({ ...current, paid_on: event.target.value }))} disabled={saving} />
                  <FieldError error={errors.paid_on} />
                </label>
              </div>
            </>
          )}

          {mode === 'void' && (
            <label className="field">
              <span className="field__label">Motivo de anulación *</span>
              <textarea className="input module-textarea" rows={3} value={reason}
                onChange={(event) => setReason(event.target.value)} minLength={FIELD_LIMITS.expenseVoidReason.min}
                maxLength={FIELD_LIMITS.expenseVoidReason.max} disabled={saving} />
              <span className="field__hint">{reason.length}/{FIELD_LIMITS.expenseVoidReason.max}</span>
              <FieldError error={errors.reason} />
            </label>
          )}

          {readOnly && <p className="field__error">Acción deshabilitada por suscripción en solo lectura.</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" className={`btn ${mode === 'void' ? 'btn--danger' : 'btn--primary'}`} disabled={saving || readOnly}>
              {saving && <Spinner size={15} />}{saving ? 'Guardando…' : mode === 'create' ? 'Guardar gasto' : mode === 'pay' ? 'Confirmar pago' : 'Confirmar anulación'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
