import { createSignal, For, onSettled, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { useI18n } from "../i18n";
import { formatMoney } from "../format";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

/** PINs are 4 to 6 digits (managers use 6). */
const MIN_PIN = 4;
const MAX_PIN = 6;
const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/**
 * Listen for hardware keys anywhere on the screen or dialog that holds `root` (UX-10). Typing in a text field is left alone,
 * a dialog opened above `root` owns the keyboard, and Enter on a button outside `root` stays that button's click.
 * `handle` returns true when it used the key.
 */
function screenKeys(root: () => HTMLElement, handle: (e: KeyboardEvent) => boolean) {
  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const el = root();
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select")) return;
      // Dialogs are portalled to the body as they open, so the last one is on top.
      const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).at(-1);
      if (dialog && !dialog.contains(el)) return;
      // A held-down Enter submits once.
      if (e.key === "Enter" && e.repeat) return void e.preventDefault();
      if (e.key === "Enter" && target && !el.contains(target) && target.closest("button, a, summary")) return;
      if (handle(e)) e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
}

/**
 * Digit keypad (56 px keys; 64 px inside `PinPad`). Hardware digits, Backspace and Enter are accepted while focus is inside it.
 * Holds no value: it reports key presses and the parent decides what they mean.
 */
export function Numpad(props: {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  onSubmit?: () => void;
  /** Optional key left of zero (for example "00" for cash entry). */
  extraKey?: { label: string; onPress: () => void };
  disabled?: boolean;
  /** False when the parent listens for hardware keys itself. */
  keyboard?: boolean;
  "data-testid"?: string;
}): JSX.Element {
  const { t } = useI18n();
  const id = () => props["data-testid"] ?? "numpad";
  const onKeyDown = (e: KeyboardEvent) => {
    if (props.keyboard === false || props.disabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) props.onDigit(e.key);
    else if (e.key === "Backspace") props.onDelete();
    else if (e.key === "Enter" && props.onSubmit) {
      if (!e.repeat) props.onSubmit();
    } else return;
    e.preventDefault();
  };
  const key = (label: string, testid: string, press: () => void, aria?: string) => (
    <button
      type="button"
      class="hy-numpad__key"
      disabled={props.disabled}
      aria-label={aria}
      data-testid={`${id()}-${testid}`}
      onClick={press}
    >
      {label}
    </button>
  );
  return (
    <div class="hy-numpad" role="group" aria-label={t("ui.numpad.label")} data-testid={id()} onKeyDown={onKeyDown}>
      <For each={DIGITS}>{(d) => key(d, d, () => props.onDigit(d))}</For>
      {props.extraKey ? key(props.extraKey.label, "extra", props.extraKey.onPress) : <span />}
      {key("0", "0", () => props.onDigit("0"))}
      <button
        type="button"
        class="hy-numpad__key"
        disabled={props.disabled}
        aria-label={t("ui.numpad.delete")}
        data-testid={`${id()}-delete`}
        onClick={() => props.onDelete()}
      >
        <Icon name="backspace" />
      </button>
    </div>
  );
}

/**
 * PIN entry. The digits live only in a closure variable: the DOM shows count dots, never the PIN
 * (no input value, no text). `length` is 4 to 6 (default 4). `onComplete` fires once when `length` digits are in, or
 * on Enter or the OK key with at least 4 digits, then the entry clears.
 */
export function PinPad(props: {
  length?: number;
  onComplete: (pin: string) => void;
  /** Already-translated error ("Wrong PIN"). Shown as an alert; entry stays cleared. */
  error?: string;
  disabled?: boolean;
  "data-testid"?: string;
}): JSX.Element {
  const { t } = useI18n();
  const length = () => Math.min(MAX_PIN, Math.max(MIN_PIN, Math.trunc(props.length ?? MIN_PIN)));
  let digits = "";
  const [count, setCount] = createSignal(0);
  const id = () => props["data-testid"] ?? "pin";

  const finish = () => {
    const pin = digits;
    digits = "";
    setCount(0);
    props.onComplete(pin);
  };
  const push = (d: string) => {
    if (props.disabled || digits.length >= length()) return;
    digits += d;
    if (digits.length === length()) finish();
    else setCount(digits.length);
  };
  /** Enter or OK: submit a PIN shorter than `length` once it has at least 4 digits. */
  const submit = () => {
    if (props.disabled || digits.length < MIN_PIN) return;
    finish();
  };
  const remove = () => {
    digits = digits.slice(0, -1);
    setCount(digits.length);
  };

  let root!: HTMLDivElement;
  // Focus comes to the pad as soon as it appears (UX-10); `data-autofocus` makes a surrounding Dialog keep it there.
  onSettled(() => root.focus());
  screenKeys(
    () => root,
    (e) => {
      if (props.disabled) return false;
      if (/^[0-9]$/.test(e.key)) push(e.key);
      else if (e.key === "Backspace") remove();
      else if (e.key === "Enter") submit();
      else {
        // Esc clears the entry and is left to the dialog, which closes.
        if (e.key === "Escape") {
          digits = "";
          setCount(0);
        }
        return false;
      }
      return true;
    },
  );

  return (
    <div ref={root} class="hy-pin" tabindex="-1" data-autofocus data-testid={id()}>
      <div
        class="hy-pin__dots"
        role="status"
        aria-label={t("ui.pin.progress", { count: count(), total: length() })}
        data-testid={`${id()}-dots`}
        data-filled={count()}
      >
        <For each={Array.from({ length: length() }, (_, i) => i)}>
          {(i) => <span class={`hy-pin__dot${i < count() ? " hy-pin__dot--filled" : ""}`} aria-hidden="true" />}
        </For>
      </div>
      <Show when={props.error}>
        <p class="hy-field__error" role="alert" data-testid={`${id()}-error`}>
          {props.error}
        </p>
      </Show>
      <Numpad
        onDigit={push}
        onDelete={remove}
        onSubmit={submit}
        keyboard={false}
        extraKey={{ label: t("ui.pin.ok"), onPress: submit }}
        disabled={props.disabled}
        data-testid={`${id()}-numpad`}
      />
    </div>
  );
}

/** First letters of the first two words of a name ("Asha Devi" -> "AD"). */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toLocaleUpperCase("en");
}

/** Staff tile for choosing who is signing in or approving. */
export function UserTile(props: {
  name: string;
  /** Already-translated role label. */
  role?: string;
  selected?: boolean;
  onSelect: () => void;
  "data-testid"?: string;
}): JSX.Element {
  return (
    <button
      type="button"
      class="hy-user-tile"
      aria-pressed={props.selected ? "true" : "false"}
      data-testid={props["data-testid"] ?? `user-${props.name}`}
      onClick={() => props.onSelect()}
    >
      <span class="hy-user-tile__initials" aria-hidden="true">
        {initials(props.name)}
      </span>
      <span class="hy-user-tile__name">{props.name}</span>
      <Show when={props.role}>
        <span class="hy-user-tile__role">{props.role}</span>
      </Show>
    </button>
  );
}

const MAX_RUPEE_DIGITS = 7;

/** Typed rupee text ("", "250", "12.5") to integer paise, without floats. */
function textToPaise(text: string): number {
  const [whole = "", frac = ""] = text.split(".");
  return Number(whole || "0") * 100 + Number(frac.padEnd(2, "0") || "0");
}

/** Integer paise as typed rupee text (16900 -> "169", 16950 -> "169.50"). */
function paiseToText(paise: number): string {
  const rest = paise % 100;
  return `${(paise - rest) / 100}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

/**
 * Amount entry on a keypad (cash tendered, opening float). Value is integer paise. The value shown on open (or set from
 * outside: a chip, another tender) is "all selected": the first digit or "." replaces it and Backspace clears it (UX-2).
 * Typed digits are rupees, "." starts paise. Change `resetKey` to select the whole value again.
 */
export function AmountField(props: {
  /** Already-translated label. */
  label: string;
  valuePaise: number;
  onChange: (paise: number) => void;
  onSubmit?: () => void;
  resetKey?: string;
  /** Highest amount allowed. Typing above it is clamped to it and `maxMessage` is shown (UX-28). */
  maxPaise?: number;
  /** Already-translated ("UPI cannot be more than the amount due"). */
  maxMessage?: string;
  /** Take hardware digits anywhere on the screen or dialog, without a click first. */
  captureKeys?: boolean;
  "data-testid"?: string;
}): JSX.Element {
  const id = () => props["data-testid"] ?? "amount";
  const [draft, setDraft] = createSignal<{ key: string | undefined; text: string } | undefined>(undefined);
  /** What the person has typed, or undefined while the current value is untouched. */
  const typed = () => {
    const d = draft();
    return d && d.key === props.resetKey && textToPaise(d.text) === props.valuePaise ? d.text : undefined;
  };
  // The `resetKey` under which the last key press was clamped: another tender or amount forgets it.
  const [clamped, setClamped] = createSignal<{ key: string | undefined } | undefined>(undefined);
  const overMax = () => clamped() !== undefined && clamped()?.key === props.resetKey && props.valuePaise === props.maxPaise;
  const apply = (text: string) => {
    const paise = textToPaise(text);
    const over = props.maxPaise !== undefined && paise > props.maxPaise;
    setClamped(over ? { key: props.resetKey } : undefined);
    // A clamped value stays as typed text: a further digit appends (and clamps again), it never replaces the amount (RC-10).
    setDraft({ key: props.resetKey, text: over ? paiseToText(props.maxPaise as number) : text });
    props.onChange(over ? (props.maxPaise as number) : paise);
  };
  const digit = (d: string) => {
    const base = typed() ?? "";
    const [whole = "", frac] = base.split(".");
    if (frac !== undefined) {
      if (frac.length < 2) apply(base + d);
      return;
    }
    const next = whole === "0" ? d : whole + d;
    if (next.length <= MAX_RUPEE_DIGITS) apply(next);
  };
  const dot = () => {
    const base = typed() ?? "";
    if (!base.includes(".")) apply(`${base}.`);
  };
  const remove = () => apply(typed()?.slice(0, -1) ?? "");

  let root!: HTMLDivElement;
  onSettled(() => {
    if (props.captureKeys) root.focus();
  });
  screenKeys(
    () => root,
    (e) => {
      if (!props.captureKeys) return false;
      if (/^[0-9]$/.test(e.key)) digit(e.key);
      else if (e.key === ".") dot();
      else if (e.key === "Backspace") remove();
      else if (e.key === "Enter" && props.onSubmit) props.onSubmit();
      else return false;
      return true;
    },
  );

  return (
    <div ref={root} class="hy-amount" tabindex="-1" data-autofocus={props.captureKeys ? "" : undefined} data-testid={id()}>
      <span class="hy-amount__label">{props.label}</span>
      <output
        class={`hy-amount__value hy-num${typed() === undefined ? " hy-amount__value--selected" : ""}`}
        aria-live="polite"
        data-selected={typed() === undefined ? "true" : "false"}
        data-testid={`${id()}-value`}
      >
        {formatMoney(props.valuePaise)}
      </output>
      <Show when={overMax()}>
        <p class="hy-field__error" role="alert" data-testid={`${id()}-max`}>
          {props.maxMessage}
        </p>
      </Show>
      <Numpad
        onDigit={digit}
        onDelete={remove}
        onSubmit={props.onSubmit}
        keyboard={!props.captureKeys}
        extraKey={{ label: ".", onPress: dot }}
        data-testid={`${id()}-numpad`}
      />
    </div>
  );
}

export type Approver = { id: string; name: string; role?: string };

/**
 * One dialog for manager approval (pick a name, then PIN) and own-PIN proof (`approvers` omitted).
 * The PIN is passed to `onSubmit` and never kept. Validity text states how long the approval lasts.
 */
export function ApprovalDialog(props: {
  open: boolean;
  /** Already-translated title ("Approve discount"). */
  title: string;
  /** Already-translated reason or action summary shown above the keypad. */
  summary?: string;
  approvers?: Approver[];
  validityMinutes?: number;
  error?: string;
  onSubmit: (result: { approverId: string | undefined; pin: string }) => void;
  onClose: () => void;
  "data-testid"?: string;
}): JSX.Element {
  const { t } = useI18n();
  const [approver, setApprover] = createSignal<string | undefined>(undefined);
  const needsApprover = () => (props.approvers?.length ?? 0) > 0;
  const [missing, setMissing] = createSignal(false);

  return (
    <Dialog open={props.open} title={props.title} onClose={props.onClose} data-testid={props["data-testid"] ?? "approval"}>
      <Show when={props.summary}>
        <p data-testid="approval-summary">{props.summary}</p>
      </Show>
      <Show when={needsApprover()}>
        <div class="hy-approval__users" role="group" aria-label={t("ui.approval.who")}>
          <For each={props.approvers}>
            {(a) => (
              <UserTile
                name={a.name}
                role={a.role}
                selected={approver() === a.id}
                data-testid={`approval-user-${a.id}`}
                onSelect={() => {
                  setApprover(a.id);
                  setMissing(false);
                }}
              />
            )}
          </For>
        </div>
        <Show when={missing()}>
          <p class="hy-field__error" role="alert" data-testid="approval-pick-user">
            {t("ui.approval.pick_user")}
          </p>
        </Show>
      </Show>
      <PinPad
        error={props.error}
        data-testid="approval-pin"
        onComplete={(pin) => {
          if (needsApprover() && !approver()) {
            setMissing(true);
            return;
          }
          props.onSubmit({ approverId: approver(), pin });
        }}
      />
      <p class="hy-approval__validity" data-testid="approval-validity">
        {t("ui.approval.validity", { minutes: props.validityMinutes ?? 2 })}
      </p>
    </Dialog>
  );
}
