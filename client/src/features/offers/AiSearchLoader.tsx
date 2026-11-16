import { useEffect, useState } from 'react';
import { useT } from '../../i18n';

const ITEMS = ['🎧', '👟', '🧥', '⌚', '📚', '🎮', '🎒', '📱', '🧸', '💍', '🕶️', '🎸', '☕', '🛋️'];

const STAGE = [0, 1, 2];

export default function AiSearchLoader() {
  const { t } = useT();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % ITEMS.length);
    }, 650);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="ai-loader" role="status" aria-live="polite">
      <div className="ai-loader-stage" aria-hidden>
        {STAGE.map((offset) => {
          const item = ITEMS[(index + offset) % ITEMS.length];
          return (
            <span key={item} className={`ai-loader-item pos-${offset}`}>
              {item}
            </span>
          );
        })}
      </div>
      <div className="ai-loader-text">
        <span className="spinner" />
        {t('form.aiSearching')}
      </div>
    </div>
  );
}
