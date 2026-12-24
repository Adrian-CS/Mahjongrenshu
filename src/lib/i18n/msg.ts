// No imports: server code can mark its messages without bundling the translations.

/**
 * Marks a string that is translated later, where it is shown (`t(error)`): server errors, messages
 * built in lib code. Returns it unchanged; it exists so the test finds the key.
 */
export function msg(key: string): string {
  return key;
}
