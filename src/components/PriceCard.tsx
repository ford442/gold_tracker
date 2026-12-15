import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import type { PriceData } from '@/types';
import { assetIcon, isGoldToken } from '@lib/assets';
import { formatPrice, formatPercent } from '@lib/utils';
import { usePriceFlash } from '@/hooks/usePriceFlash';
import { useDataProvenance } from '@/hooks/useDataProvenance';
import { PriceStamp } from './PriceStamp';

interface Props {
  data: PriceData;
  goldPrice?: number; // for premium/discount calculation
}

// Asset icons mapping — see src/lib/assets.ts
export function PriceCard({ data, goldPrice }: Props) {
  const flash = usePriceFlash(data.price);
  const { greyOut } = useDataProvenance();
  const grey = greyOut ? ' sim-grey' : '';
  const isPositive24h = data.change24h >= 0;
  const isPositive7d = data.change7d >= 0;
  const isGoldTokenAsset = isGoldToken(data.id);
  const premium = isGoldTokenAsset && goldPrice && !greyOut ? ((data.price - goldPrice) / goldPrice) * 100 : null;

  const sparkData = data.sparkline.slice(-24).map((p) => ({ price: p.price }));
  const icon = assetIcon(data.id);

  return (
    <div 
      className="card-hover glass-card"
      style={{
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        cursor: 'default',
      }} 
      role="article" 
      aria-label={`${data.name} price card`}
    >
      {/* Header with icon */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span 
            style={{ 
              fontSize: '1.3rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '36px',
              height: '36px',
              background: 'var(--color-surface2)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
            }}
            aria-hidden="true"
          >
            {icon}
          </span>
          <div>
            <span style={{ 
              fontSize: 'var(--font-sm)', 
              color: 'var(--color-text)', 
              fontWeight: 700, 
              letterSpacing: '0.02em' 
            }}>
              {data.symbol}
            </span>
            <div style={{ 
              fontSize: 'var(--font-xxs)', 
              color: 'var(--color-muted)', 
              marginTop: '2px',
              fontWeight: 500
            }}>
              {data.name}
            </div>
          </div>
        </div>
        {premium !== null && (
          <span className={`badge ${premium >= 0 ? 'badge-green' : 'badge-red'}`}>
            {premium >= 0 ? '↑ +' : '↓ '}{premium.toFixed(2)}% vs spot
          </span>
        )}
      </div>

      {/* Price — bold and dominant, monospaced for precision */}
      <div 
        className={`mono-num${flash === 'up' ? ' flash-up' : flash === 'down' ? ' flash-down' : ''}${grey}`}
        style={{ 
          fontSize: '1.55rem', 
          fontWeight: 800, 
          color: 'var(--color-text)', 
          letterSpacing: '-0.03em',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {formatPrice(data.price)}
      </div>

      <PriceStamp item={data} />

      {/* Change chips */}
      <div className={grey.trim()} style={{ display: 'flex', gap: '6px', position: 'relative', zIndex: 2 }}>
        <span className={`change-chip ${isPositive24h ? 'change-chip-green' : 'change-chip-red'}`}>
          {isPositive24h ? '↑' : '↓'} 24h {formatPercent(data.change24h)}
        </span>
        <span className={`change-chip ${isPositive7d ? 'change-chip-green' : 'change-chip-red'}`}>
          {isPositive7d ? '↑' : '↓'} 7d {formatPercent(data.change7d)}
        </span>
      </div>

      {/* Sparkline */}
      {sparkData.length > 1 && (
        <div className={grey.trim()} style={{ height: '48px', width: '100%', marginTop: '2px', position: 'relative', zIndex: 2 }} aria-hidden="true">
          <ResponsiveContainer width="100%" height={48}>
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id={`gradient-${data.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop 
                    offset="5%" 
                    stopColor={isPositive24h ? 'var(--color-green)' : 'var(--color-red)'} 
                    stopOpacity={0.25} 
                  />
                  <stop 
                    offset="95%" 
                    stopColor={isPositive24h ? 'var(--color-green)' : 'var(--color-red)'} 
                    stopOpacity={0} 
                  />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="price"
                stroke={isPositive24h ? 'var(--color-green)' : 'var(--color-red)'}
                strokeWidth={1.5}
                fill={`url(#gradient-${data.id})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
