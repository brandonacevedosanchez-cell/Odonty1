import { formatBogotaDateTimeShort } from '../utils/format.js';

/** Lista las notas aclaratorias de un registro con fecha en hora de Bogotá. */
export default function ClarificationsList({ clarifications }) {
  const notes = Array.isArray(clarifications) ? clarifications : [];
  if (notes.length === 0) return null;

  return (
    <div className="clarifications">
      <h3 className="clarifications__title">
        {notes.length === 1 ? 'Nota aclaratoria' : `Notas aclaratorias (${notes.length})`}
      </h3>
      <ul className="clarifications__list">
        {notes.map((note) => (
          <li className="clarification" key={note.id}>
            <span className="clarification__meta">
              Nota del {formatBogotaDateTimeShort(note.created_at)} — {note.created_by_name || 'Usuario'}:
            </span>{' '}
            <span className="clarification__text">{note.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
