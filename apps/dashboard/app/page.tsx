/**
 * Dashboard landing — Phase 1 placeholder.
 *
 * Once auth is wired up (Phase 1), this redirects signed-in users to /sessions
 * and unsigned users to /login.
 *
 * See docs/development-plan.md Phase 1 and docs/wireframes.md §12.
 */
export default function Home() {
  return (
    <main style={{ padding: '4rem 2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Sentinel — Dashboard</h1>
      <p>Scaffold placeholder. Wire up Supabase Auth in Phase 1.</p>
    </main>
  );
}
