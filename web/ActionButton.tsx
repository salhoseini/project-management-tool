import { type ReactNode, useState } from 'react';

interface Props {
  className?: string;
  disabled?: boolean;
  action: () => Promise<unknown>;
  onDone: () => void;
  children: ReactNode;
}

/** A button for a single request, which shows the reason if it fails. */
export function ActionButton({ className, disabled, action, onDone, children }: Props) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    setError('');
    try {
      await action();
      onDone();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className={className} disabled={disabled || busy} onClick={handleClick}>{children}</button>
      </div>
    </div>
  );
}
