import { BookOpen, LayoutDashboard, ListChecks, MessageCircle, Mic, Settings, Users } from 'lucide-react';

/**
 * Single source of truth for the sidebar and the mobile navigation.
 * `end` stops "/" from staying highlighted on child routes.
 */
export const NAV_ITEMS = [
  { to: '/', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/contacts', label: 'Contacts', shortLabel: 'Contacts', icon: Users },
  { to: '/ledger', label: 'Ledger', shortLabel: 'Ledger', icon: BookOpen },
  { to: '/voice-logs', label: 'Voice Logs', shortLabel: 'Voice', icon: Mic },
  { to: '/pending-actions', label: 'Pending Actions', shortLabel: 'Pending', icon: ListChecks },
  { to: '/whatsapp', label: 'WhatsApp', shortLabel: 'WhatsApp', icon: MessageCircle },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];
