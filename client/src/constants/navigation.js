import { BookOpen, LayoutDashboard, ListChecks, MessageCircle, Mic, Settings, Users } from 'lucide-react';

/**
 * Single source of truth for the desktop and mobile application navigation.
 */
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Ledger', shortLabel: 'Ledger', icon: LayoutDashboard, end: true },
  { to: '/contacts', label: 'Contacts', shortLabel: 'Contacts', icon: Users },
  { to: '/ledger', label: 'Transactions', shortLabel: 'Transactions', icon: BookOpen },
  { to: '/voice-logs', label: 'Voice Logs', shortLabel: 'Voice', icon: Mic },
  { to: '/pending-actions', label: 'Pending Actions', shortLabel: 'Pending', icon: ListChecks },
  { to: '/whatsapp', label: 'WhatsApp', shortLabel: 'WhatsApp', icon: MessageCircle },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];
