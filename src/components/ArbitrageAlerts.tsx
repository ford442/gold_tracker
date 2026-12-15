import { Toaster } from 'react-hot-toast';
import { useAlertStore } from '@/store/alertStore';
import { useAlertRules } from '@/hooks/useAlertRules';
import { usePriceStore } from '@/store/priceStore';
import { useDataProvenance } from '@/hooks/useDataProvenance';
import { PriceStamp } from './PriceStamp';
import { formatPrice, computeSpread } from '@lib/utils';
import { AlertRulesManager } from './alerts/AlertRulesManager';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';

const TOASTER_OPTIONS = {
  style: {
    background: 'var(--color-surface-solid)',
    color: 'var(--color-text)',
    border: '1px solid var(--color-border)',
    fontSize: '0.85rem',
  },
};

function MicroSparkline({ data, color }: { data: { price: number }[]; color: string }) {
  if (data.length < 2) return null;
  return (
    <div style={{ width: '80px', height: '32px' }} aria-hidden="true">
      <ResponsiveContainer width="100%" height={32}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`micro-${color.replace(/[^a-z]/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="price"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#micro-${color.replace(/[^a-z]/g, '')})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const ALERT_ICONS: Record<string, string> = {
  arbitrage: '⚡',
  price: '📈',
  fidelity: '📊',
  premium: '🏅',
  info: 'ℹ️',
};

export function ArbitrageAlerts() {
  useAlertRules();

  const { alerts, dismissAlert, clearAll } = useAlertStore();
  const { prices } = usePriceStore();
  const provenance = useDataProvenance();
  const live = provenance.signalsAllowed;

  const paxg = prices['pax-gold'];
  const xaut = prices['tether-gold'];
  const activeAlerts = alerts.filter((a) => !a.dismissed);
  const spread = paxg && xaut ? computeSpread(paxg.price, xaut.price) : null;

  const paxgSparkData = paxg?.sparkline?.slice(-12).map((p) => ({ price: p.price })) ?? [];
  const xautSparkData = xaut?.sparkline?.slice(-12).map((p) => ({ price: p.price })) ?? [];

  return (
    <section aria-label="Alerts" style={{ marginBottom: 'var(--space-2xl)' }}>
      <Toaster position="top-right" toastOptions={TOASTER_OPTIONS} />

      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 'var(--space-lg)',
      }}>
        <h2 className="section-heading">
          <span className="heading-icon">🔔</span>
          Alerts
        </h2>
        {activeAlerts.length > 0 && (
          <button
            onClick={clearAll}
            aria-label="Clear all alerts"
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              background: 'transparent',
              color: 'var(--color-muted)',
              cursor: 'pointer',
              fontSize: 'var(--font-xs)',
              fontWeight: 500,
            }}
          >
            Clear all
          </button>
        )}
      </div>

      <AlertRulesManager />

      {/* PAXG vs XAUT spread with micro-sparklines — "live" only when the prices are */}
      {paxg && xaut && (
        <div
          className="card-hover glass-card"
          style={{
            padding: '16px 18px',
            marginBottom: '16px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '16px',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div>
              <div style={{
                fontSize: 'var(--font-xs)',
                color: 'var(--color-muted)',
                fontWeight: 600,
                marginBottom: '2px',
              }}>
                PAXG
              </div>
              <div className={live ? undefined : 'sim-grey'} style={{ fontWeight: 700, fontSize: 'var(--font-base)' }}>
                {formatPrice(paxg.price)}
              </div>
              <PriceStamp item={paxg} />
            </div>
            <div className={live ? undefined : 'sim-grey'}>
              <MicroSparkline data={paxgSparkData} color="var(--color-green)" />
            </div>
          </div>
          <div style={{ fontSize: '1.3rem', color: 'var(--color-muted)' }}>⇄</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div>
              <div style={{
                fontSize: 'var(--font-xs)',
                color: 'var(--color-muted)',
                fontWeight: 600,
                marginBottom: '2px',
              }}>
                XAUT
              </div>
              <div className={live ? undefined : 'sim-grey'} style={{ fontWeight: 700, fontSize: 'var(--font-base)' }}>
                {formatPrice(xaut.price)}
              </div>
              <PriceStamp item={xaut} />
            </div>
            <div className={live ? undefined : 'sim-grey'}>
              <MicroSparkline data={xautSparkData} color="var(--color-blue)" />
            </div>
          </div>
          {spread !== null && (
            <div style={{ marginLeft: 'auto' }}>
              <div style={{
                fontSize: 'var(--font-xs)',
                color: 'var(--color-muted)',
                fontWeight: 600,
                marginBottom: '2px',
              }}>
                Spread
              </div>
              {live ? (
                <div style={{
                  fontWeight: 700,
                  fontSize: '1.2rem',
                  color: Math.abs(spread) > 0.5 ? 'var(--color-gold)' : 'var(--color-green)',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  {spread >= 0 ? '↑ +' : '↓ '}{spread.toFixed(3)}%
                </div>
              ) : (
                // No gold/green "opportunity" colouring and no spread figure off non-live prices.
                <div style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--color-muted)' }}>—</div>
              )}
            </div>
          )}
          {!live && (
            <div
              role="status"
              data-testid="arb-spread-suppressed"
              style={{ flexBasis: '100%', fontSize: 'var(--font-xs)', fontWeight: 600, color: 'var(--color-red)' }}
            >
              Spread and alert rules paused — {provenance.suppressedReason}
            </div>
          )}
        </div>
      )}

      {/* Alert history */}
      {activeAlerts.length === 0 ? (
        <div className="glass-card" style={{
          padding: '32px',
          textAlign: 'center',
          color: 'var(--color-muted)',
          fontSize: 'var(--font-base)',
        }}>
          <div style={{ fontSize: '1.8rem', marginBottom: '10px', opacity: 0.7 }}>✅</div>
          <div style={{ fontWeight: 500 }}>No active alerts</div>
          <div style={{ fontSize: 'var(--font-xs)', marginTop: '6px' }}>
            Rules are evaluated on each price tick. Add or edit rules above.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {activeAlerts.map((alert) => (
            <div
              key={alert.id}
              className="card-hover glass-card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                borderColor: alert.type === 'arbitrage' ? 'rgba(240,200,69,0.3)' : undefined,
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{
                  fontSize: 'var(--font-base)',
                  fontWeight: 600,
                  color: 'var(--color-text)',
                  lineHeight: 1.4,
                }}>
                  {ALERT_ICONS[alert.type] ?? 'ℹ️ '}{' '}
                  {alert.message}
                </div>
                <div style={{
                  fontSize: 'var(--font-xs)',
                  color: 'var(--color-muted)',
                  marginTop: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}>
                  <span>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                  {alert.ruleName && (
                    <span className="badge badge-accent">{alert.ruleName}</span>
                  )}
                  {alert.spread !== undefined && (
                    <span className={`badge ${alert.spread > 0.5 ? 'badge-gold' : 'badge-green'}`}>
                      Spread: {alert.spread >= 0 ? '+' : ''}{alert.spread.toFixed(2)}%
                    </span>
                  )}
                  {alert.value !== undefined && alert.type !== 'arbitrage' && (
                    <span className="badge badge-gold">
                      Value: {alert.value.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => dismissAlert(alert.id)}
                aria-label="Dismiss alert"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-muted)',
                  fontSize: '1.1rem',
                  padding: '4px',
                  flexShrink: 0,
                  minWidth: '32px',
                  minHeight: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 'var(--radius-sm)',
                  transition: 'color 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-red)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--color-muted)'; }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
