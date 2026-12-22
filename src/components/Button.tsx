import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";

export type ButtonProps = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "class"> & {
  /** `danger-outline` is a destructive action that must not compete with the primary (UX-22). */
  variant?: "primary" | "secondary" | "danger" | "danger-outline";
  /** 56 px, bold: Send, Pay, Settle (UX-6). */
  size?: "large";
  /** Shortcut key label ("F8"). Hidden on touch-only devices; never the only way to act. */
  keyHint?: string;
  class?: string;
};

/** Touch target is >= 44 px via the `--hy-touch-target` token. Pass `data-testid` for UI tests. */
export function Button(props: ButtonProps): JSX.Element {
  const rest = omit(props, "variant", "size", "keyHint", "class", "children", "type");
  return (
    <button
      {...rest}
      type={props.type ?? "button"}
      class={`hy-btn hy-btn--${props.variant ?? "secondary"}${props.size ? ` hy-btn--${props.size}` : ""}${props.class ? ` ${props.class}` : ""}`}
    >
      {props.children}
      {props.keyHint ? (
        <kbd class="hy-key-hint" aria-hidden="true">
          {props.keyHint}
        </kbd>
      ) : null}
    </button>
  );
}
