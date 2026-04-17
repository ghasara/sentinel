import Link from 'next/link';
import type { Route } from 'next';
import { SignOutButton } from './sign-out-button';

export function TopNav({
  email,
  orgName,
  role,
}: {
  email: string;
  orgName: string | null;
  role: string | null;
}) {
  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <nav className="flex items-center gap-6">
          <Link href="/" className="text-base font-semibold">
            Sentinel
          </Link>
          <NavLink href="/sessions">Sessions</NavLink>
          <NavLink href="/manifests">Manifests</NavLink>
          <NavLink href="/appeals">Appeals</NavLink>
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-neutral-500 md:inline">
            {orgName ?? 'No org'}
            {role ? ` · ${role}` : ''}
          </span>
          <SignOutButton email={email} />
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href as Route} className="text-sm text-neutral-600 hover:text-neutral-900">
      {children}
    </Link>
  );
}
