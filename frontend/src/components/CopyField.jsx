import { useState } from 'react';

// Shows something that can only be seen once, such as an invite link, ready to copy.
export function CopyField({ label, value }) {
  const [isCopied, setIsCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setIsCopied(true);
  }

  return (
    <div className="copy-field">
      <label>
        {label}
        <input value={value} readOnly onFocus={(event) => event.target.select()} />
      </label>
      {/* Browsers only offer the clipboard on https and on localhost. */}
      {navigator.clipboard && (
        <button type="button" className="button" onClick={copy}>{isCopied ? 'Copied' : 'Copy'}</button>
      )}
    </div>
  );
}
