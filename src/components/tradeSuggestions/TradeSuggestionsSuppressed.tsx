import type { PriceProvenance } from '@lib/dataProvenance';

interface Props {
  provenance: PriceProvenance;
}

/** Replaces the suggestions list while prices are simulated or cached. */
export function TradeSuggestionsSuppressed({ provenance }: Props) {
  const what = provenance.isMock ? 'simulated' : 'cached';
  return (
    <div
      className="glass-card"
      role="status"
      data-testid="trade-suggestions-suppressed"
      style={{ padding: '24px', marginBottom: 'var(--space-2xl)' }}
    >
      <h2 className="section-heading" style={{ marginBottom: '12px' }}>
        <span className="heading-icon">💡</span> Trading Intelligence
      </h2>
      <div
        style={{
          padding: '20px',
          textAlign: 'center',
          border: '1px dashed var(--color-red)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--color-muted)',
        }}
      >
        <div style={{ fontSize: '1.6rem', marginBottom: '8px' }} aria-hidden="true">⛔</div>
        <div style={{ fontWeight: 700, color: 'var(--color-red)', marginBottom: '6px' }}>
          Trade suggestions are disabled — prices are {what}
        </div>
        <div style={{ fontSize: 'var(--font-sm)', maxWidth: '420px', margin: '0 auto', lineHeight: 1.5 }}>
          {provenance.suppressedReason} Signals resume automatically once live quotes load.
        </div>
      </div>
    </div>
  );
}
