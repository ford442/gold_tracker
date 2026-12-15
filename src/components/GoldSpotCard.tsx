import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import type { GoldSpot } from '@/types';
import { formatPrice, formatPercent } from '@lib/utils';
import { usePriceFlash } from '@/hooks/usePriceFlash';
import { useDataProvenance } from '@/hooks/useDataProvenance';
import { PriceStamp } from './PriceStamp';

interface Props {
  data: GoldSpot;
}

export function GoldSpotCard({ data }: Props) {
  const flash = usePriceFlash(data.price);
  const provenance = useDataProvenance();
  // Spot metals are fetched separately from crypto, so simulated crypto does not
  // make a real spot quote simulated — but a mock quote or a saved snapshot is not live.
  const notLive = data.isMock === true || provenance.isCached;
  const badge = data.isMock ? 'Simulated' : provenance.isCached ? 'Cached' : 'Live';
  const grey = notLive ? ' sim-grey' : '';
  const isPositive = data.change24h >= 0;
  const sparkData = data.sparkline.slice(-24).map((p) => ({ price: p.price }));

  return (
    <div 
      className="card-hover glass-card-gold"
      style={{
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        cursor: 'default',
      }} 
      role="article" 
      aria-label="Spot Gold price card"
    >
      {/* Gold ambient corner glow */}
      <div 
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '140px',
          height: '140px',
          background: 'radial-gradient(circle at top right, rgba(212,175,55,0.12) 0%, transparent 65%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
        aria-hidden="true"
      />
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span 
            style={{ 
              fontSize: '1.3rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              background: 'linear-gradient(135deg, rgba(212,175,55,0.20), rgba(212,175,55,0.07))',
              borderRadius: 'var(--radius-md)',
              border: '1px solid rgba(212,175,55,0.28)',
            }}
            aria-hidden="true"
          >
            🥇
          </span>
          <div>
            <span style={{ 
              fontSize: 'var(--font-sm)', 
              color: 'var(--color-gold)', 
              fontWeight: 700, 
              letterSpacing: '0.05em',
              textTransform: 'uppercase'
            }}>
              XAU / Spot Gold
            </span>
            <div style={{ 
              fontSize: 'var(--font-xxs)', 
              color: 'var(--color-muted)', 
              marginTop: '2px',
              fontWeight: 500,
              letterSpacing: '0.04em'
            }}>
              {data.unit}
            </div>
          </div>
        </div>
        <span 
          className={`badge ${notLive ? 'badge-red' : 'badge-gold'}`}
          style={{ 
            fontSize: '0.6rem',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          {badge}
        </span>
      </div>

      <div 
        className={`mono-num${flash === 'up' ? ' flash-up' : flash === 'down' ? ' flash-down' : ''}${grey}`}
        style={{ 
          fontSize: 'var(--font-2xl)', 
          fontWeight: 800, 
          color: 'var(--color-gold)', 
          letterSpacing: '-0.03em',
          textShadow: '0 0 28px rgba(212,175,55,0.18)',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {formatPrice(data.price)}
      </div>

      <PriceStamp item={data} kind="spot" />

      <div className={grey.trim()} style={{ display: 'flex', gap: '8px', fontSize: 'var(--font-sm)', position: 'relative', zIndex: 2 }}>
        {data.changesAvailable === false ? (
          <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-xs)' }}>24h / 7d change n/a — live spot feed</span>
        ) : (
          <>
        <span className={`change-chip ${isPositive ? 'change-chip-green' : 'change-chip-red'}`}>
          {isPositive ? '↑' : '↓'} 24h {formatPercent(data.change24h)}
        </span>
        <span className={`change-chip ${data.change7d >= 0 ? 'change-chip-green' : 'change-chip-red'}`}>
          {data.change7d >= 0 ? '↑' : '↓'} 7d {formatPercent(data.change7d)}
        </span>
          </>
        )}
      </div>

      {sparkData.length > 1 && (
        <div style={{ height: '52px', width: '100%', marginTop: '2px', position: 'relative', zIndex: 2 }} aria-hidden="true">
          <ResponsiveContainer width="100%" height={52}>
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-gold)" stopOpacity={0.40} />
                  <stop offset="95%" stopColor="var(--color-gold)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="price"
                stroke="var(--color-gold)"
                strokeWidth={2}
                fill="url(#goldGradient)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
