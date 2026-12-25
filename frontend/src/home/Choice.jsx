import { useId } from 'react';

/** A row of boxes where exactly one is chosen. "value" is its place in the list. */
export function Choice({ legend, options, value, onChange }) {
  const name = useId();
  return (
    <fieldset className="options">
      <legend className="visually-hidden">{legend}</legend>
      {options.map((option, i) => (
        <label key={option}>
          <input type="radio" name={name} checked={i === value} onChange={() => onChange(i)} />
          {option}
        </label>
      ))}
    </fieldset>
  );
}
