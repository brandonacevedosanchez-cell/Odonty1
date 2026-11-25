import { useAuth } from '../context/AuthContext.jsx';
import { isSubscriptionReadOnly } from '../utils/subscription.js';

export default function useSubscriptionReadOnly() {
  const { subscription } = useAuth();
  return isSubscriptionReadOnly(subscription);
}
