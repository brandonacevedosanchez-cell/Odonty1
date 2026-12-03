import { useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '../../components/Feedback.jsx';
import Icon from '../../components/Icon.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import useSubscriptionReadOnly from '../../hooks/useSubscriptionReadOnly.js';
import { listExpenses } from '../../services/billingService.js';
import { PERMISSIONS } from '../../utils/permissions.js';
import { formatCop, formatDateKey, requestIfAllowed, EXPENSE_CATEGORIES } from './billingUtils.js';
import ExpenseModal from './ExpenseModal.jsx';

const PAGE_SIZE = 50;
const EXPENSE_STATUSES = [
  ['pendiente', 'Pendiente'],
  ['pagado', 'Pagado'],
  ['anulado', 'Anulado'],
];

const STATUS_TONES = { pendiente: 'warning', pagado: 'success', anulado: 'neutral' };

export default function ExpensesPanel() {
  const { can } = usePermissions();
  const canManage = can(PERMISSIONS.EXPENSES_MANAGE);
  const readOnly = useSubscriptionReadOnly();
  const [filters, setFilters] = useState({
    status: '',
    category: '',
    from_date: '',
    to_date: '',
  });
  const [applied, setApplied] = useState(filters);
  const [offset, setOffset] = useState(0);
  const [modal, setModal] = useState(null);
  const expensesQuery = useAsync(
    () => requestIfAllowed(canManage, () => listExpenses({ ...applied, limit: PAGE_SIZE, offset })),
    { enabled: canManage, deps: [canManage, applied, offset] },
  );
  const expenses = Array.isArray(expensesQuery.data?.data) ? expensesQuery.data.data : [];
  const total = Number.isFinite(expensesQuery.data?.total) ? expensesQuery.data.total : expenses.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.floor(offset / PAGE_SIZE) + 1;

  if (!canManage) return null;

  function applyFilters(event) {
    event.preventDefault();
    setApplied({ ...filters });
    setOffset(0);
  }

  function clearFilters() {
    const empty = { status: '', category: '', from_date: '', to_date: '' };
    setFilters(empty);
    setApplied(empty);
    setOffset(0);
  }

  async function onSaved() {
    setModal(null);
    await expensesQuery.reload();
  }

  return (
    <section className="panel section" aria-labelledby="expenses-heading">
      <div className="module-section-heading">
        <div>
          <h2 className="panel__title" id="expenses-heading">Gastos de la clínica</h2>
          <p className="module-muted">{total} registros</p>
        </div>
        <div className="billing-actions">
          <button type="button" className="btn btn--primary" onClick={() => setModal({ mode: 'create' })} disabled={readOnly}>
            <Icon name="plus" size={16} /> Nuevo gasto
          </button>
          {readOnly && <span className="billing-readonly-note">Solo lectura: no se pueden registrar cambios.</span>}
        </div>
      </div>

      <form className="billing-filters" onSubmit={applyFilters}>
        <label className="field">
          <span className="field__label">Estado</span>
          <select className="input" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
            <option value="">Todos</option>
            {EXPENSE_STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field__label">Categoría</span>
          <select className="input" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}>
            <option value="">Todas</option>
            {EXPENSE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field__label">Desde</span>
          <input className="input" type="date" value={filters.from_date}
            onChange={(event) => setFilters((current) => ({ ...current, from_date: event.target.value }))} />
        </label>
        <label className="field">
          <span className="field__label">Hasta</span>
          <input className="input" type="date" value={filters.to_date}
            onChange={(event) => setFilters((current) => ({ ...current, to_date: event.target.value }))} />
        </label>
        <div className="billing-filter-actions">
          <button type="submit" className="btn btn--secondary btn--sm">Aplicar filtros</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>Limpiar</button>
        </div>
      </form>

      {expensesQuery.loading && <LoadingState message="Cargando gastos…" />}
      {!expensesQuery.loading && expensesQuery.error && (
        <ErrorState
          title={expensesQuery.errorObject?.status === 404 ? 'No encontrado' : 'No se pudieron cargar los gastos'}
          message={expensesQuery.error}
          onRetry={() => expensesQuery.reload()}
        />
      )}
      {!expensesQuery.loading && !expensesQuery.error && expenses.length === 0 && (
        <EmptyState title="Sin gastos" text="No hay gastos que coincidan con los filtros." />
      )}
      {!expensesQuery.loading && !expensesQuery.error && expenses.length > 0 && (
        <div className="table-wrap">
          <table className="table table--responsive billing-table">
            <thead>
              <tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Proveedor</th><th>Monto</th><th>Estado</th><th>Vencimiento</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td data-label="Fecha" className="cell-nowrap">{formatDateKey(expense.expense_date)}</td>
                  <td data-label="Categoría">{expense.category}</td>
                  <td data-label="Descripción" className="billing-truncate" title={expense.description || ''}>{expense.description}</td>
                  <td data-label="Proveedor" className="billing-truncate" title={expense.supplier || ''}>{expense.supplier || '—'}</td>
                  <td data-label="Monto" className="cell-nowrap">{formatCop(expense.amount)}</td>
                  <td data-label="Estado">
                    <span className={`badge badge--${STATUS_TONES[expense.status] ?? 'neutral'}`}>{expense.status}</span>
                  </td>
                  <td data-label="Vencimiento" className="cell-nowrap">{formatDateKey(expense.due_date)}</td>
                  <td data-label="Acciones">
                    <div className="table-actions">
                      {expense.status === 'pendiente' && (
                        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setModal({ mode: 'pay', expense })} disabled={readOnly}>
                          Pagar
                        </button>
                      )}
                      {expense.status !== 'anulado' && (
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setModal({ mode: 'void', expense })} disabled={readOnly}>
                          Anular
                        </button>
                      )}
                    </div>
                    {readOnly && expense.status !== 'anulado' && <span className="billing-readonly-note">Solo lectura</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="billing-pagination" role="navigation" aria-label="Paginación de gastos">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0 || expensesQuery.loading}>
          Anterior
        </button>
        <span>Página {page} de {pages} · {total} gastos</span>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total || expensesQuery.loading}>
          Siguiente
        </button>
      </div>

      {modal && (
        <ExpenseModal
          mode={modal.mode}
          expense={modal.expense}
          readOnly={readOnly}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
    </section>
  );
}
