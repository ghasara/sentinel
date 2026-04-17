import { redirect } from 'next/navigation';

/**
 * Dashboard root — always redirects to /sessions once authenticated.
 * Unauth users are bounced to /login by middleware before they reach here.
 */
export default function Home() {
  redirect('/sessions');
}
