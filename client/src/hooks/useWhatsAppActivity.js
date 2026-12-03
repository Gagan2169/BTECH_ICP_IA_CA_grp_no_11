import { fetchWhatsAppActivity } from '../lib/whatsappApi';
import { useAsyncData } from './useAsyncData';

/** GET /whatsapp/activity — real last-message and last-processing facts. */
export const useWhatsAppActivity = ({ enabled = true } = {}) =>
  useAsyncData(fetchWhatsAppActivity, 'activity', { enabled, refreshMs: 5000 });

export default useWhatsAppActivity;
