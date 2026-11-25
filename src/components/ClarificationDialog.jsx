import { useEffect, useId, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';
import {
  CLARIFICATION_TEXT_MAX_LENGTH,
  CLARIFICATION_TEXT_MIN_LENGTH,
} from '../constants/apiValues.js';

/**
 * Modal para agregar una nota aclaratoria a un registro clínico.
 * Valida en el front (10–2000 caracteres) y delega el envío en `onSubmit(text)`.
 * El backend sigue validando permisos y devuelve el registro actualizado.
 */
export default function ClarificationDialog({
  open,
  recordLabel = '',
  loading = false,
  error = '',
  confirmDisabled = false,
  onCancel,
  onSubmit,
}) {
  const counterId = useId();
  const textRef = useRef(null);
  const [text, setText] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (open) {
      setText('');
      setValidationError('');
    }
  }, [open]);

  const trimmed = text.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < CLARIFICATION_TEXT_MIN_LENGTH;

  function handleSubmit() {
    if (trimmed.length < CLARIFICATION_TEXT_MIN_LENGTH) {
      setValidationError(`La nota debe tener al menos ${CLARIFICATION_TEXT_MIN_LENGTH} caracteres.`);
      return;
    }
    setValidationError('');
    onSubmit(trimmed);
  }

  return (
    <ConfirmDialog
      open={open}
      title="Nota aclaratoria"
      confirmLabel={loading ? 'Guardando…' : 'Guardar nota'}
      loading={loading}
      confirmDisabled={confirmDisabled}
      error={validationError || error}
      initialFocusRef={textRef}
      onConfirm={handleSubmit}
      onCancel={onCancel}
    >
      <p className="module-muted">
        La nota se agrega al registro sin modificar los datos originales.
      </p>
      {recordLabel && <p className="clarification-dialog__record">{recordLabel}</p>}
      <label className="field">
        <span className="field__label">Texto de la nota</span>
        <textarea
          ref={textRef}
          className="input module-textarea"
          rows={5}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (validationError) setValidationError('');
          }}
          maxLength={CLARIFICATION_TEXT_MAX_LENGTH}
          aria-describedby={counterId}
          disabled={loading}
        />
        <span
          id={counterId}
          className={`field__hint clarification-dialog__counter ${tooShort ? 'clarification-dialog__counter--error' : ''}`.trim()}
        >
          {trimmed.length}/{CLARIFICATION_TEXT_MAX_LENGTH} caracteres · mínimo {CLARIFICATION_TEXT_MIN_LENGTH}
        </span>
      </label>
    </ConfirmDialog>
  );
}
