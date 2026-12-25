import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

interface CountdownBadgeProps {
  phaseEndsAt: number | null;
  serverNow: number;
  enableTickSound?: boolean;
}

export function CountdownBadge({
  phaseEndsAt,
  serverNow,
  enableTickSound = true,
}: CountdownBadgeProps) {
  const offsetRef = useRef(serverNow - Date.now());
  const lastTickSecRef = useRef<number | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    offsetRef.current = serverNow - Date.now();
  }, [serverNow]);

  useEffect(() => {
    if (!phaseEndsAt) {
      setRemainingSec(0);
      lastTickSecRef.current = null;
      return;
    }

    const update = () => {
      const estServerNow = Date.now() + offsetRef.current;
      const secs = Math.max(0, Math.ceil((phaseEndsAt - estServerNow) / 1000));
      setRemainingSec(secs);

      if (enableTickSound && secs > 0 && secs <= 5 && lastTickSecRef.current !== secs) {
        lastTickSecRef.current = secs;
        soundEngine.playCue('tick');
      }
    };

    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [phaseEndsAt, enableTickSound]);

  if (!phaseEndsAt) return null;

  return (
    <div className={`timer-box ${remainingSec <= 5 ? 'urgent' : ''}`} aria-live="polite">
      {String(remainingSec).padStart(2, '0')}s
    </div>
  );
}
