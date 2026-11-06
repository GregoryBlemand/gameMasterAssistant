import { hpClass, hpPercent } from '../lib/utils.js';

export function HpBar({ current, max, large = false }) {
  return (
    <div className={`hp-bar ${large ? 'lg' : ''}`}>
      <div className={`hp-fill ${hpClass(current, max)}`} style={{ width: `${hpPercent(current, max)}%` }} />
    </div>
  );
}
