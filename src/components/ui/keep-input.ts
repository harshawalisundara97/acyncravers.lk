type State = { error?: string; ok?: boolean } | undefined;

/**
 * For a form's `onReset`. React resets a form after every server action, refused or not, which wipes typed fields and
 * puts drop-downs and choices back to their first value. This keeps the input unless the save went through.
 */
export const keepRefusedInput = (state: State) => (e: React.FormEvent<HTMLFormElement>) => {
  if (!state?.ok) e.preventDefault();
};

/** For a form whose fields all live in React state: a reset would only make the page disagree with that state. */
export const keepInput = keepRefusedInput(undefined);
