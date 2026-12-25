import { InputField } from "./form-field";

/**
 * The code from an authenticator app (`appCodeSchema`). No `maxLength`: it would cut a pasted
 * "123 456" short before the schema strips the space.
 */
export function AppCodeField({ error }: { error?: string }) {
  return (
    <InputField
      id="code"
      name="code"
      type="text"
      label="6-digit code"
      inputMode="numeric"
      autoComplete="one-time-code"
      required
      error={error}
    />
  );
}

/** A recovery code (`recoveryCodeSchema`). Keyboards must not change its case, and browsers must not remember it. */
export function RecoveryCodeField({ error }: { error?: string }) {
  return (
    <InputField
      id="code"
      name="code"
      type="text"
      label="Recovery code"
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      required
      error={error}
    />
  );
}
