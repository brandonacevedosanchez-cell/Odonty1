import { useEffect, useState } from 'react';
import { Alert, EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { getPatientStatement } from '../../services/billingService.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { formatCop, moneyFromCents, moneyToCents, requestIfAllowed } from './billingUtils.js';
import InvoiceDetailPanel from './InvoiceDetailPanel.jsx';
import InvoiceTable from './InvoiceTable.jsx';

export default function PatientInvoicesSection({ patientId }) {
  const { can } = usePermissions();
  const canView = can(PERMISSIONS.BILLING_VIEW);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  useEffect(() => setSelectedInvoiceId(null), [patientId]);
  const statementQuery = useAsync(
    () => requestIfAllowed(canView, () => getPatientStatement(patientId)),
    { enabled: canView && Boolean(patientId), deps: [canView, patientId] },
  );
  const statement = statementQuery.data;

  if (!canView) return null;

  function updateInvoice(updated) {
    statementQuery.setData((current) => {
      if (!current) return current;
      const invoices = (current.invoices ?? []).map((invoice) => invoice.id === updated.id ? updated : invoice);
      const active = invoices.filter((invoice) => invoice.status !== 'anulada');
      const sum = (field, fallback) => {
        const amounts = active.map((invoice) => moneyToCents(invoice[field]));
        if (amounts.some((amount) => amount === null)) return fallback;
        return moneyFromCents(amounts.reduce((total, amount) => total + amount, 0n));
      };
      return {
        ...current,
        invoices,
        total_invoiced: sum('total', current.total_invoiced),
        total_paid: sum('paid_amount', current.total_paid),
        balance: sum('balance', current.balance),
        open_invoices: active.filter((invoice) => ['pendiente', 'parcial'].includes(invoice.status)).length,
      };
    });
  }

  return (
    <section className="billing-patient-statement" aria-labelledby="patient-invoices-heading">
      <h3 className="panel__title" id="patient-invoices-heading">Facturas</h3>
      {!statementQuery.loading && statementQuery.error && (
        <ErrorState
          title={statementQuery.errorObject?.status === 404 ? 'No encontrado' : 'No se pudo cargar el estado de cuenta'}
          message={statementQuery.error}
          onRetry={() => statementQuery.reload()}
        />
      )}
      {!statementQuery.error
        && (statementQuery.loading || (statement?.patient_id != null && String(statement.patient_id) !== String(patientId)))
        && <LoadingState message="Cargando estado de cuenta…" showSlowNotice={false} />}
      {!statementQuery.loading && !statementQuery.error && statement && String(statement.patient_id) === String(patientId) && (
        <>
          <dl className="billing-statement-summary">
            <div><dt>Total facturado</dt><dd>{formatCop(statement.total_invoiced)}</dd></div>
            <div><dt>Total pagado</dt><dd>{formatCop(statement.total_paid)}</dd></div>
            <div><dt>Saldo</dt><dd>{formatCop(statement.balance)}</dd></div>
            <div><dt>Facturas abiertas</dt><dd>{statement.open_invoices ?? 0}</dd></div>
          </dl>
          {statement.invoices?.length
            ? <InvoiceTable invoices={statement.invoices} onSelect={(invoice) => setSelectedInvoiceId(invoice.id)} />
            : <EmptyState title="Sin facturas" text="Este paciente aún no tiene facturas." />}
          {selectedInvoiceId != null && (
            <InvoiceDetailPanel invoiceId={selectedInvoiceId} onUpdated={updateInvoice} />
          )}
        </>
      )}
      {!statementQuery.loading && !statementQuery.error && !statement && (
        <Alert type="info">No hay estado de cuenta disponible.</Alert>
      )}
    </section>
  );
}
