import { Alert } from './Feedback.jsx';
import { FEATURE_UNAVAILABLE_MESSAGE } from '../utils/apiAvailability.js';

/** Aviso común para endpoints que aún no existen en el servidor de producción. */
export default function UnavailableNotice({ children, className = '' }) {
  return (
    <Alert type="info" className={className}>
      {children || FEATURE_UNAVAILABLE_MESSAGE}
    </Alert>
  );
}
