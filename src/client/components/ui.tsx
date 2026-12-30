import { useEffect, useRef, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import type { Objective } from '../engine/types';
import { CrateArt, DropArt, Icon, IceArt, Star, TREATS, TangleArt, TreatArt, type IconName } from './art';
import { VILLAINS, VillainArt } from './villains';

interface ButtonProps {
  children: ReactNode;
  onClick: () => void;
  tone?: 'primary' | 'mint' | 'sky' | 'lavender' | 'plain' | 'danger';
  size?: 'normal' | 'big' | 'small';
  disabled?: boolean;
  className?: string;
}

export function Button({
  children,
  onClick,
  tone = 'plain',
  size = 'normal',
  disabled,
  className = '',
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${tone} btn-${size} ${className}`}
      disabled={disabled}
      onClick={() => {
        sound.tap();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        sound.tap();
        onClick();
      }}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Switch({
  children,
  on,
  onClick,
}: {
  children: ReactNode;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" onClick={onClick}>
      {children}
      <i aria-hidden="true" />
    </button>
  );
}

export function Modal({
  title,
  onClose,
  children,
  className = '',
}: {
  title: string;
  /** Omit for dialogs that need an explicit choice. */
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={ref}
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          {onClose && <IconButton icon="close" label="Close" onClick={onClose} />}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Stars({ count, className = '' }: { count: number; className?: string }) {
  return (
    <span className={`stars ${className}`} role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} filled={n <= count} />
      ))}
    </span>
  );
}

function objectiveLabel(o: Objective): string {
  switch (o.type) {
    case 'collect':
      return TREATS[o.color!].name;
    case 'crates':
      return 'Crates';
    case 'ice':
      return 'Frost';
    case 'tangles':
      return 'Tangles';
    case 'drops':
      return o.drop === 'milk' ? 'Milk bowls' : 'Golden fish';
    case 'villain':
      return VILLAINS[o.villain!].name;
  }
}

function ObjectiveArt({ o }: { o: Objective }) {
  switch (o.type) {
    case 'collect':
      return <TreatArt color={o.color!} />;
    case 'crates':
      return <CrateArt hp={1} />;
    case 'ice':
      return <IceArt layers={1} />;
    case 'tangles':
      return <TangleArt />;
    case 'drops':
      return <DropArt kind={o.drop!} />;
    case 'villain':
      return <VillainArt id={o.villain!} />;
  }
}

export function ObjectiveChip({ objective }: { objective: Objective }) {
  const left = objective.target - objective.progress;
  return (
    <div
      className={`goal ${left <= 0 ? 'goal-done' : ''}`}
      role="img"
      aria-label={`${objectiveLabel(objective)}: ${left <= 0 ? 'done' : `${left} to go`}`}
    >
      <span className="goal-art">
        <ObjectiveArt o={objective} />
      </span>
      {left <= 0 ? <Icon name="check" /> : <b key={left}>{left}</b>}
    </div>
  );
}

/** A short message that never gets in the way of a finger. */
export function Toast({ children }: { children: ReactNode }) {
  return (
    <div className="toast" role="status">
      {children}
    </div>
  );
}

export function SpeechBubble({
  children,
  side = 'left',
}: {
  children: ReactNode;
  /** Side the speaker is on. */
  side?: 'left' | 'right';
}) {
  return <div className={`bubble bubble-${side}`}>{children}</div>;
}
