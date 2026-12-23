import { UserRole } from '@foodloop/shared-types';

export interface NavLinkItem {
  label: string;
  href: string;
}

export interface RoleNavigationConfig {
  title: string;
  portalLabel: string;
  dashboardHref: string;
  profileHref: string;
  links: NavLinkItem[];
}

export const PUBLIC_NAV_LINKS: NavLinkItem[] = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Impact Metrics', href: '/impact' },
];

export const ROLE_NAVIGATION: Record<UserRole, RoleNavigationConfig> = {
  DONOR: {
    title: 'Donor Portal',
    portalLabel: 'Donor Console',
    dashboardHref: '/donor/dashboard',
    profileHref: '/donor/profile',
    links: [
      { label: 'Overview', href: '/donor/dashboard' },
      { label: 'Create Listing', href: '/donor/create-listing' },
      { label: 'Active Listings', href: '/donor/listings' },
      { label: 'Rescue History', href: '/donor/history' },
      { label: 'Profile & Verification', href: '/donor/profile' },
    ],
  },
  NGO: {
    title: 'NGO Network',
    portalLabel: 'NGO Console',
    dashboardHref: '/ngo/dashboard',
    profileHref: '/ngo/profile',
    links: [
      { label: 'Overview', href: '/ngo/dashboard' },
      { label: 'Discover Food', href: '/ngo/discover' },
      { label: 'Active Reservations', href: '/ngo/reservations' },
      { label: 'Pickup Logs', href: '/ngo/pickups' },
      { label: 'Profile & Verification', href: '/ngo/profile' },
    ],
  },
  VOLUNTEER: {
    title: 'Volunteer Corps',
    portalLabel: 'Courier Console',
    dashboardHref: '/volunteer/dashboard',
    profileHref: '/volunteer/profile',
    links: [
      { label: 'Overview', href: '/volunteer/dashboard' },
      { label: 'Available Tasks', href: '/volunteer/tasks' },
      { label: 'Rescue History', href: '/volunteer/history' },
      { label: 'Profile & Equipment', href: '/volunteer/profile' },
    ],
  },
  ADMIN: {
    title: 'System Admin',
    portalLabel: 'Admin Console',
    dashboardHref: '/admin/dashboard',
    profileHref: '/admin/dashboard',
    links: [
      { label: 'Operations Hub', href: '/admin/dashboard' },
      { label: 'User Directory', href: '/admin/users' },
      { label: 'Listings Audit', href: '/admin/listings' },
      { label: 'Verifications', href: '/admin/verifications' },
    ],
  },
};
