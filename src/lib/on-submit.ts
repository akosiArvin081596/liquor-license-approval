import type { FormEvent } from "react";

// A form `action` is reset by React 19 when the action settles, which can wipe a code typed
// right after an error; onSubmit keeps what the user typed.
export function onSubmit(handler: (form: FormData) => Promise<void>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handler(new FormData(event.currentTarget));
  };
}
