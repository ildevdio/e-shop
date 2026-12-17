import { useId } from 'react';

interface TechGridPatternProps {
  className?: string;
  opacity?: number;
  color?: string;
  size?: number;
  withNodes?: boolean;
}

/**
 * Grade geométrica ortogonal oficial da identidade Focus V3.
 *
 * Implementa a linguagem visual descrita no Manual V3 (grids ortogonais
 * minimalistas com linhas delgadas e nós técnicos em #5500B2 ou #FFFFFF).
 */
export default function TechGridPattern({
  className = '',
  opacity = 0.18,
  color = '#5500B2',
  size = 48,
  withNodes = true,
}: TechGridPatternProps) {
  const patternId = useId();

  return (
    <svg
      className={`absolute pointer-events-none ${className}`}
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
      style={{ opacity }}
      aria-hidden="true"
    >
      <defs>
        <pattern id={patternId} x="0" y="0" width={size} height={size} patternUnits="userSpaceOnUse">
          <path
            d={`M ${size} 0 L 0 0 0 ${size}`}
            fill="none"
            stroke={color}
            strokeWidth="0.75"
          />
          {withNodes && (
            <circle cx="0" cy="0" r="1.25" fill={color} fillOpacity="0.65" />
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}
