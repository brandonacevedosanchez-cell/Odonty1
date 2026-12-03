import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../../components/Feedback.jsx';
import { FieldError } from '../../components/FormField.jsx';
import Icon from '../../components/Icon.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { addPayment, getInvoice, getInvoicePdf, voidInvoice } from '../../services/billingService.js';
import { FIELD_LIMITS } from '../../constants/fieldLimits.js';
import { getFieldErrors, getFormErrorMessage } from '../../utils/errors.js';
import { normalizeMoneyInput } from '../../utils/validators.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import {
  formatCop,
  formatDateKey,
  isMoneyInputLexicallyValid,
  invoiceActionAvailability,
  moneyText,
  requestIfAllowed,
  todayInBogota,
  validateInvoicePayment,
  validateVoidReason,
  PAYMENT_METHODS,
} from './billingUtils.js';
import { InvoiceStatus } from './InvoiceTable.jsx';

function displayDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Bogota',
    }).format(date);
}

export default function InvoiceDetailPanel({ invoiceId, onUpdated }) {
  const { can } = usePermissions();
  const canView = can(PERMISSIONS.BILLING_VIEW);
  const canCreate = can(PERMISSIONS.BILLING_CREATE);
  const canVoid = can(PERMISSIONS.BILLING_VOID);
  const canAudit = can(PERMISSIONS.AUDIT_VIEW);
  const subscriptionReadOnly = useSubscriptionReadOnly();
  const detailQuery = useAsync(
    () => requestIfAllowed(canView, () => getInvoice(invoiceId)),
    { enabled: canView && Boolean(invoiceId), deps: [canView, invoiceId] },
  );
  const invoice = detailQuery.data;
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [paymentValues, setPaymentValues] = useState({
    amount: '',
    method: 'efectivo',
    paid_on: todayInBogota(),
    reference: '',
    notes: '',
  });
  const [voidReason, setVoidReason] = useState('');
  const [paymentErrors, setPaymentErrors] = useState({});
  const [paymentError, setPaymentError] = useState('');
  const [voidError, setVoidError] = useState('');
  const [voidFieldError, setVoidFieldError] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [savingVoid, setSavingVoid] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const actions = useMemo(() => invoiceActionAvailability(invoice, {
    view: canView,
    create: canCreate,
    void: canVoid,
    audit: canAudit,
  }), [invoice, canView, canCreate, canVoid, canAudit]);

  if (!invoiceId) return null;
  if (detailQuery.error) {
    return (
      <section className="panel section billing-detail" aria-labelledby="billing-detail-heading">
        <h2 className="panel__title" id="billing-detail-heading">Detalle de factura</h2>
        <ErrorState
          title={detailQuery.errorObject?.status === 404 ? 'No encontrado' : 'No se pudo cargar la factura'}
          message={detailQuery.error}
          onRetry={() => detailQuery.reload()}
        />
      </section>
    );
  }
  if (detailQuery.loading || invoice?.id == null || String(invoice.id) !== String(invoiceId)) {
    return (
      <section className="panel section billing-detail" aria-labelledby="billing-detail-heading">
        <h2 className="panel__title" id="billing-detail-heading">Detalle de factura</h2>
        <LoadingState message="Cargando detalle de factura…" showSlowNotice={false} />
      </section>
    );
  }

  async function submitPayment(event) {
    event.preventDefault();
    if (savingPayment || subscriptionReadOnly) return;
    const errors = validateInvoicePayment(paymentValues, invoice.balance);
    setPaymentErrors(errors);
    setPaymentError('');
    if (Object.values(errors).some(Boolean)) return;
    setSavingPayment(true);
    try {
      const updated = await addPayment(invoice.id, {
        amount: moneyText(paymentValues.amount),
        method: paymentValues.method,
        paid_on: paymentValues.paid_on || undefined,
        reference: paymentValues.reference.trim() || undefined,
        notes: paymentValues.notes.trim() || undefined,
      });
      detailQuery.setData(updated);
      onUpdated?.(updated);
      setPaymentOpen(false);
      setPaymentValues({
        amount: '',
        method: 'efectivo',
        paid_on: todayInBogota(),
        reference: '',
        notes: '',
      });
      setPaymentErrors({});
    } catch (failure) {
      const fieldErrors = getFieldErrors(failure);
      setPaymentErrors(fieldErrors);
      setPaymentError(Object.keys(fieldErrors).length ? '' : getFormErrorMessage(failure));
    } finally {
      setSavingPayment(false);
    }
  }

  async function submitVoid(event) {
    event.preventDefault();
    if (savingVoid || subscriptionReadOnly) return;
    const reasonError = validateVoidReason(voidReason);
    setVoidFieldError(reasonError);
    setVoidError('');
    if (reasonError) return;
    setSavingVoid(true);
    try {
      const updated = await voidInvoice(invoice.id, voidReason.trim());
      detailQuery.setData(updated);
      onUpdated?.(updated);
      setVoidOpen(false);
      setVoidReason('');
    } catch (failure) {
      setVoidError(getFormErrorMessage(failure));
    } finally {
      setSavingVoid(false);
    }
  }

  async function downloadPdf() {
    if (pdfLoading) return;
    setPdfLoading(true);
    setPdfError('');
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    let objectUrl = '';
    try {
      const { blob, filename } = await getInvoicePdf(invoice.id);
      objectUrl = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = objectUrl;
      } else {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (failure) {
      tab?.close();
      setPdfError(getFormErrorMessage(failure));
    } finally {
      setPdfLoading(false);
    }
  }

  const methods = PAYMENT_METHODS;
  const payments = Array.isArray(invoice.payments) ? invoice.payments : [];
  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const writeAvailable = actions.canPay || actions.canVoid;

  return (
    <section className="panel section billing-detail" aria-labelledby="billing-detail-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="billing-detail-heading">
            Factura <span className="billing-truncate" title={invoice.number}>{invoice.number}</span>
          </h2>
          <p className="module-muted billing-long-text" title={`${invoice.patient_name ?? ''} · ${invoice.patient_document ?? ''}`}>
            {invoice.patient_name || '—'} · Documento {invoice.patient_document || '—'}
          </p>
        </div>
        <div className="billing-actions">
          {actions.canPay && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setPaymentValues((current) => ({ ...current, amount: String(invoice.balance ?? '') }));
                setPaymentErrors({});
                setPaymentError('');
                setPaymentOpen(true);
              }}
              disabled={subscriptionReadOnly}
            >
              Registrar pago
            </button>
          )}
          {actions.canVoid && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => { setVoidError(''); setVoidFieldError(''); setVoidOpen(true); }}
              disabled={subscriptionReadOnly}
            >
              Anular
            </button>
          )}
          {actions.canDownload && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={downloadPdf} disabled={pdfLoading}>
              {pdfLoading ? <Spinner size={15} /> : <Icon name="download" size={15} />}
              {pdfLoading ? 'Preparando PDF…' : 'Descargar PDF'}
            </button>
          )}
          {actions.canAudit && (
            <Link
              className="btn btn--secondary btn--sm"
              to={`/auditoria?entity_type=invoice&entity_id=${encodeURIComponent(invoice.id)}`}
            >
              <Icon name="audit" size={15} /> Ver historial de cambios
            </Link>
          )}
        </div>
      </div>

      {subscriptionReadOnly && writeAvailable && (
        <Alert type="error">La suscripción está en solo lectura. Las acciones de escritura están deshabilitadas.</Alert>
      )}
      {pdfError && <Alert type="error">{pdfError}</Alert>}

      <dl className="billing-detail-grid">
        <div><dt>Emisión</dt><dd>{formatDateKey(invoice.issue_date)}</dd></div>
        <div><dt>Vencimiento</dt><dd className={invoice.is_overdue ? 'billing-overdue' : ''}>{formatDateKey(invoice.due_date)}</dd></div>
        <div><dt>Estado</dt><dd><InvoiceStatus status={invoice.status} /></dd></div>
        <div><dt>Notas</dt><dd className="billing-long-text" title={invoice.notes || ''}>{invoice.notes || '—'}</dd></div>
      </dl>

      {invoice.status === 'anulada' && (
        <dl className="billing-detail-grid billing-detail-grid--void">
          <div><dt>Motivo de anulación</dt><dd className="billing-long-text" title={invoice.void_reason || ''}>{invoice.void_reason || '—'}</dd></div>
          <div><dt>Anulada el</dt><dd>{displayDateTime(invoice.voided_at)}</dd></div>
        </dl>
      )}

      <div className="billing-detail-block">
        <h3 className="panel__title">Ítems</h3>
        {items.length === 0 ? <EmptyState title="Sin ítems" text="La factura no contiene ítems." /> : (
          <div className="table-wrap">
            <table className="table table--responsive">
              <thead><tr><th>Descripción</th><th>CUPS</th><th>Cantidad</th><th>Precio unitario</th><th>Total</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id ?? `${item.cups_code}-${item.description}`}>
                    <td data-label="Descripción" className="billing-truncate" title={item.description || ''}>{item.description || '—'}</td>
                    <td data-label="CUPS">{item.cups_code || '—'}</td>
                    <td data-label="Cantidad">{item.quantity}</td>
                    <td data-label="Precio unitario" className="cell-nowrap">{formatCop(item.unit_price)}</td>
                    <td data-label="Total" className="cell-nowrap">{formatCop(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="billing-detail-block">
        <h3 className="panel__title">Pagos</h3>
        {payments.length === 0 ? <EmptyState title="Sin pagos" text="Todavía no se registran pagos para esta factura." /> : (
          <div className="table-wrap">
            <table className="table table--responsive">
              <thead><tr><th>Monto</th><th>Método</th><th>Fecha</th><th>Referencia</th><th>Notas</th></tr></thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td data-label="Monto" className="cell-nowrap">{formatCop(payment.amount)}</td>
                    <td data-label="Método">{payment.method}</td>
                    <td data-label="Fecha">{formatDateKey(payment.paid_on)}</td>
                    <td data-label="Referencia" className="billing-truncate" title={payment.reference || ''}>{payment.reference || '—'}</td>
                    <td data-label="Notas" className="billing-truncate" title={payment.notes || ''}>{payment.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <dl className="billing-totals billing-totals--detail">
        <div><dt>Subtotal</dt><dd>{formatCop(invoice.subtotal)}</dd></div>
        <div><dt>Descuento</dt><dd>{formatCop(invoice.discount)}</dd></div>
        <div><dt>Total</dt><dd>{formatCop(invoice.total)}</dd></div>
        <div><dt>Pagado</dt><dd>{formatCop(invoice.paid_amount)}</dd></div>
        <div className="billing-totals__grand"><dt>Saldo</dt><dd>{formatCop(invoice.balance)}</dd></div>
      </dl>

      {paymentOpen && (
        <div className="billing-action-form">
          <h3 className="panel__title">Registrar pago o abono</h3>
          {paymentError && <Alert type="error">{paymentError}</Alert>}
          {subscriptionReadOnly && <Alert type="error">La suscripción está en solo lectura. No se puede registrar el pago.</Alert>}
          <form className="form" onSubmit={submitPayment} noValidate>
            <div className="module-form-grid">
              <label className="field">
                <span className="field__label">Monto (COP)</span>
                <input className="input" type="text" inputMode="decimal" maxLength={FIELD_LIMITS.moneyAmount.max} value={paymentValues.amount}
                  onChange={(event) => {
                    if (isMoneyInputLexicallyValid(event.target.value)) {
                      setPaymentValues((current) => ({ ...current, amount: normalizeMoneyInput(event.target.value) }));
                    }
                  }} disabled={savingPayment} />
                <FieldError error={paymentErrors.amount} />
              </label>
              <label className="field">
                <span className="field__label">Método</span>
                <select className="input" value={paymentValues.method}
                  onChange={(event) => setPaymentValues((current) => ({ ...current, method: event.target.value }))} disabled={savingPayment}>
                  {methods.map((method) => <option key={method} value={method}>{method}</option>)}
                </select>
                <FieldError error={paymentErrors.method} />
              </label>
              <label className="field">
                <span className="field__label">Fecha</span>
                <input className="input" type="date" max={todayInBogota()} value={paymentValues.paid_on}
                  onChange={(event) => setPaymentValues((current) => ({ ...current, paid_on: event.target.value }))} disabled={savingPayment} />
                <FieldError error={paymentErrors.paid_on} />
              </label>
              <label className="field">
                <span className="field__label">Referencia</span>
                <input className="input" value={paymentValues.reference}
                  onChange={(event) => setPaymentValues((current) => ({ ...current, reference: event.target.value }))}
                  maxLength={FIELD_LIMITS.paymentReference.max} disabled={savingPayment} />
                <FieldError error={paymentErrors.reference} />
              </label>
              <label className="field module-form-grid__wide">
                <span className="field__label">Notas</span>
                <textarea className="input module-textarea" rows={2} value={paymentValues.notes}
                  onChange={(event) => setPaymentValues((current) => ({ ...current, notes: event.target.value }))}
                  maxLength={FIELD_LIMITS.paymentNotes.max} disabled={savingPayment} />
                <span className="field__hint">{paymentValues.notes.length}/{FIELD_LIMITS.paymentNotes.max}</span>
                <FieldError error={paymentErrors.notes} />
              </label>
            </div>
            {subscriptionReadOnly && <p className="field__error">Acción deshabilitada por suscripción en solo lectura.</p>}
            <div className="form__actions">
              <button type="button" className="btn btn--secondary" onClick={() => setPaymentOpen(false)} disabled={savingPayment}>Cancelar</button>
              <button type="submit" className="btn btn--primary" disabled={savingPayment || subscriptionReadOnly}>
                {savingPayment && <Spinner size={15} />}{savingPayment ? 'Registrando…' : 'Registrar pago'}
              </button>
            </div>
          </form>
        </div>
      )}

      {voidOpen && (
        <div className="billing-action-form">
          <h3 className="panel__title">Anular factura</h3>
          {voidError && <Alert type="error">{voidError}</Alert>}
          {subscriptionReadOnly && <Alert type="error">La suscripción está en solo lectura. No se puede anular la factura.</Alert>}
          <form className="form" onSubmit={submitVoid} noValidate>
            <label className="field">
              <span className="field__label">Motivo *</span>
              <textarea className="input module-textarea" rows={3} value={voidReason}
                onChange={(event) => setVoidReason(event.target.value)} minLength={FIELD_LIMITS.invoiceVoidReason.min}
                maxLength={FIELD_LIMITS.invoiceVoidReason.max} disabled={savingVoid} />
              <span className="field__hint">{voidReason.length}/{FIELD_LIMITS.invoiceVoidReason.max}</span>
              <FieldError error={voidFieldError} />
            </label>
            {subscriptionReadOnly && <p className="field__error">Acción deshabilitada por suscripción en solo lectura.</p>}
            <div className="form__actions">
              <button type="button" className="btn btn--secondary" onClick={() => setVoidOpen(false)} disabled={savingVoid}>Cancelar</button>
              <button type="submit" className="btn btn--danger" disabled={savingVoid || subscriptionReadOnly}>
                {savingVoid && <Spinner size={15} />}{savingVoid ? 'Anulando…' : 'Confirmar anulación'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
