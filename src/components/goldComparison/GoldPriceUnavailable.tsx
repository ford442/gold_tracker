export function GoldPriceUnavailable() {
  return (
    <div className="glass-card" style={{ padding: 'var(--space-lg)', color: 'var(--color-muted)', fontSize: 'var(--font-sm)' }} role="status">
      Live gold price unavailable — waiting for the spot metals or PAXG/XAUT feed.
    </div>
  );
}
