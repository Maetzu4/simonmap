// Small form fields of the mapping panel: they commit on change (blur or Enter).
/** Number input that commits on change (blur or Enter), not on every keystroke. */
export function Num(props: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  onCommit: (v: number) => void;
}) {
  return (
    <label class="dev-field">
      <span>{props.label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={props.step ?? 0.01}
        min={props.min}
        value={props.value}
        onChange={(e) => {
          const v = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
          if (Number.isFinite(v)) props.onCommit(v);
        }}
      />
    </label>
  );
}

export function Text(props: {
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (v: string) => void;
}) {
  return (
    <label class="dev-field wide">
      <span>{props.label}</span>
      <input
        type="text"
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onCommit((e.currentTarget as HTMLInputElement).value)}
      />
    </label>
  );
}
