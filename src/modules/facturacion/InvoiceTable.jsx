import { formatCop, formatDateKey } from './billingUtils.js';

const STATUS_LABELS = {
  pendiente: 'Pendiente',
  parcial: 'Parcial',
  pagada: 'Pagada',
  anulada: 'Anulada',
};

const STATUS_TONES = {
  pendiente: 'warning',
  parcial: 'info',
  pagada: 'success',
  anulada: 'neutral',
};

export function InvoiceStatus({ status }) {
  const label = STATUS_LABELS[status] ?? status ?? '—';
  const tone = STATUS_TONES[status] ?? 'neutral';
  return <span className={`badge badge--${tone}`}>{label}</span>;
}

export default function InvoiceTable({ invoices = [], onSelect }) {
  return (
    <div className="table-wrap">
      <table className="table table--responsive billing-table">
        <thead>
          <tr>
            <th scope="col">Factura</th>
            <th scope="col">Paciente</th>
            <th scope="col">Emisión</th>
            <th scope="col">Vencimiento</th>
            <th scope="col">Total</th>
            <th scope="col">Pagado</th>
            <th scope="col">Saldo</th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr
              key={invoice.id}
              className="billing-table__row"
              onClick={() => onSelect(invoice)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(invoice);
                }
              }}
              tabIndex={0}
              aria-label={`Abrir factura ${invoice.number}`}
            >
              <td data-label="Factura">
                <button
                  type="button"
                  className="link-button billing-table__invoice"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(invoice);
                  }}
                  title={invoice.number}
                >
                  {invoice.number}
                </button>
              </td>
              <td data-label="Paciente" className="billing-truncate" title={invoice.patient_name || ''}>
                {invoice.patient_name || '—'}
              </td>
              <td data-label="Emisión" className="cell-nowrap">{formatDateKey(invoice.issue_date)}</td>
              <td
                data-label="Vencimiento"
                className={`cell-nowrap ${invoice.is_overdue ? 'billing-overdue' : ''}`.trim()}
              >
                {formatDateKey(invoice.due_date)}
                {invoice.is_overdue && <span className="sr-only">, vencida</span>}
              </td>
              <td data-label="Total" className="cell-nowrap">{formatCop(invoice.total)}</td>
              <td data-label="Pagado" className="cell-nowrap">{formatCop(invoice.paid_amount)}</td>
              <td data-label="Saldo" className="cell-nowrap">{formatCop(invoice.balance)}</td>
              <td data-label="Estado"><InvoiceStatus status={invoice.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
