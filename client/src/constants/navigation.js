import { BookOpen, ListTodo, Mic, Settings, Users } from 'lucide-react';

/**
 * Single source of truth for the sidebar and the mobile navigation.
 * `end` stops "/" from staying highlighted on child routes.
 */
export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', shortLabel: 'Dashboard', icon: BookOpen, end: true },
  { to: '/contacts', label: 'Contacts', shortLabel: 'Contacts', icon: Users },
  { to: '/voice-logs', label: 'Voice Logs', shortLabel: 'Voice', icon: Mic },
  { to: '/pending-actions', label: 'Pending Actions', shortLabel: 'Pending', icon: ListTodo },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];
