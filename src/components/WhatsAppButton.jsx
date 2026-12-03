import Icon from './Icon.jsx';

/**
 * Botón verde de WhatsApp. La visibilidad la decide quien lo usa con
 * `whatsappAccess(can)`; este componente solo pinta la acción.
 */
export default function WhatsAppButton({ onClick, label = 'WhatsApp', disabled = false, className = '' }) {
  return (
    <button
      type="button"
      className={`btn btn--whatsapp btn--sm ${className}`.trim()}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name="whatsapp" size={15} /> {label}
    </button>
  );
}
