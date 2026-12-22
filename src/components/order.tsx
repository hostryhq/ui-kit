import { createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { useI18n } from "../i18n";
import { formatMoney } from "../format";
import { Icon } from "./Icon";
import { CheckRow, SegmentedControl, Stepper, type SegmentOption } from "./controls";

/** Category strip for order entry. */
export function CategoryTabs(props: {
  label: string;
  categories: { id: string; label: string }[];
  selected: string | undefined;
  onSelect: (id: string) => void;
}): JSX.Element {
  return (
    <SegmentedControl
      label={props.label}
      options={props.categories.map((c) => ({ id: c.id, label: c.label, "data-testid": `category-${c.id}` }))}
      selected={props.selected}
      onSelect={props.onSelect}
      data-testid="category-tabs"
    />
  );
}

export type VegMark = "veg" | "nonveg" | "egg";

/** Item button: one tap adds. Shows the veg mark (shape + text, not colour alone) and the item code. */
export function ItemTile(props: {
  name: string;
  pricePaise: number;
  code?: string;
  veg?: VegMark;
  unavailable?: boolean;
  onAdd: () => void;
  "data-testid"?: string;
}): JSX.Element {
  const { t } = useI18n();
  return (
    <button
      type="button"
      class="hy-item-tile"
      disabled={props.unavailable}
      data-testid={props["data-testid"] ?? `item-${props.code ?? props.name}`}
      onClick={() => props.onAdd()}
    >
      <span class="hy-item-tile__top">
        <span class="hy-item-tile__code hy-num">{props.code}</span>
        <Show when={props.veg}>
          {(v) => (
            <span class={`hy-veg hy-veg--${v()}`} role="img" aria-label={t(`ui.veg.${v()}`)}>
              <span class="hy-veg__dot" aria-hidden="true" />
            </span>
          )}
        </Show>
      </span>
      <span class="hy-item-tile__name">{props.name}</span>
      <span class="hy-item-tile__meta hy-num">{formatMoney(props.pricePaise)}</span>
      <Show when={props.unavailable}>
        <span class="hy-item-tile__meta">{t("ui.item.unavailable")}</span>
      </Show>
    </button>
  );
}

/** Responsive grid of `ItemTile`s. */
export function QuickItemGrid(props: { label: string; children?: JSX.Element }): JSX.Element {
  return (
    <div class="hy-item-grid" role="group" aria-label={props.label} data-testid="quick-items">
      {props.children}
    </div>
  );
}

export type ModifierOption = { id: string; label: string; pricePaise?: number };

/**
 * Modifier group. One choice (`max` of 1) renders radios, otherwise checkboxes capped at `max`.
 * Shows "Required" and a plain message when fewer than `min` are chosen.
 */
export function ModifierGroup(props: {
  name: string;
  options: ModifierOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  min?: number;
  max?: number;
  "data-testid"?: string;
}): JSX.Element {
  const { t } = useI18n();
  const min = () => props.min ?? 0;
  const max = () => props.max ?? props.options.length;
  const single = () => max() === 1;
  const short = () => props.selected.length < min();
  const toggle = (id: string, on: boolean) => {
    if (single()) props.onChange(on ? [id] : []);
    else props.onChange(on ? [...props.selected, id] : props.selected.filter((x) => x !== id));
  };
  return (
    <fieldset class="hy-modifier" data-testid={props["data-testid"] ?? `modifier-${props.name}`}>
      <legend>
        {props.name}
        <Show when={min() > 0}>
          <span class="hy-badge hy-badge--neutral">{t("ui.modifier.required")}</span>
        </Show>
      </legend>
      <For each={props.options}>
        {(o) => {
          const checked = () => props.selected.includes(o.id);
          const full = () => !single() && !checked() && props.selected.length >= max();
          return (
            <label class="hy-checkrow">
              <input
                type={single() ? "radio" : "checkbox"}
                name={single() ? `mod-${props.name}` : undefined}
                checked={checked()}
                disabled={full()}
                data-testid={`modifier-option-${o.id}`}
                onChange={(e) => toggle(o.id, e.currentTarget.checked)}
              />
              <span class="hy-checkrow__label">{o.label}</span>
              <Show when={o.pricePaise}>
                <span class="hy-checkrow__hint hy-num">+{formatMoney(o.pricePaise ?? 0)}</span>
              </Show>
            </label>
          );
        }}
      </For>
      <Show when={short()}>
        <span class="hy-field__error" role="alert" data-testid="modifier-short">
          {t("ui.modifier.choose_min", { min: min() })}
        </span>
      </Show>
    </fieldset>
  );
}

export type SentLevel = "local" | "hub" | "cloud" | "hand";

const SENT_ICON = { local: "clock", hub: "arrow-circle", cloud: "check-circle", hand: "users" } as const;

/** Where an order line has reached: this device, the LAN hub, the cloud, or given by hand. Icon + text. */
export function SentIndicator(props: { level: SentLevel; "data-testid"?: string }): JSX.Element {
  const { t } = useI18n();
  return (
    <span class={`hy-sent hy-sent--${props.level}`} data-testid={props["data-testid"] ?? "sent-indicator"}>
      <Icon name={SENT_ICON[props.level]} />
      {t(`ui.sent.${props.level}`)}
    </span>
  );
}

export type OrderLineData = {
  id: string;
  name: string;
  qty: number;
  /** Line total in paise, computed by the app. */
  totalPaise: number;
  state: "draft" | "sent" | "cancelled";
  sent?: SentLevel;
  modifiers?: string[];
  note?: string;
};

/** A row of the totals block above the total (subtotal, discount, charges, tax, round-off). Figures come from the app. */
export type OrderTotalRow = {
  id: string;
  /** Already-translated label. */
  label: string;
  amountPaise: number;
  /** Shows a remove button on the row (discount, service charge). */
  onRemove?: () => void;
  /** Already-translated accessible name of the remove button. */
  removeLabel?: string;
};

/** One order line. A draft has a quantity stepper and a remove button; a sent line has a menu; both sit on the line (UX-15). */
export function OrderLine(props: {
  line: OrderLineData;
  /** Keyboard-selected line (counter): focus ring bar and a surface step. */
  selected?: boolean;
  onQtyChange?: (qty: number) => void;
  onRemove?: () => void;
  /** Sent lines only: "Cancel item" in the line's menu. */
  onCancel?: () => void;
}): JSX.Element {
  const { t } = useI18n();
  const l = () => props.line;
  const [menu, setMenu] = createSignal(false);
  return (
    <li
      class={`hy-order-line hy-order-line--${l().state}${props.selected ? " hy-order-line--selected" : ""}`}
      data-state={l().state}
      data-selected={props.selected ? "true" : undefined}
      aria-current={props.selected ? "true" : undefined}
      data-testid={`order-line-${l().id}`}
    >
      <div class="hy-order-line__main">
        <span class="hy-order-line__name">
          <Show when={l().state === "cancelled"}>
            <span class="hy-badge hy-badge--danger">{t("ui.order.cancelled")}</span>
          </Show>
          {l().name}
        </span>
        <Show when={l().modifiers?.length}>
          <span class="hy-order-line__mods">{l().modifiers?.join(", ")}</span>
        </Show>
        <Show when={l().note}>
          <span class="hy-order-line__mods">{l().note}</span>
        </Show>
        <Show when={l().state === "sent" && l().sent}>{(s) => <SentIndicator level={s()} />}</Show>
        <Show when={menu() && l().state === "sent" && props.onCancel}>
          <button
            type="button"
            // The last line of a scrolling list would otherwise open its menu out of view (RC-9).
            ref={(el: HTMLButtonElement) => queueMicrotask(() => el.scrollIntoView?.({ block: "nearest" }))}
            class="hy-order-line__action hy-order-line__action--cancel"
            data-testid={`cancel-line-${l().id}`}
            onClick={() => {
              setMenu(false);
              props.onCancel?.();
            }}
          >
            {t("ui.order.cancel_item")}
          </button>
        </Show>
      </div>
      <Show
        when={l().state === "draft" && props.onQtyChange}
        fallback={
          <span class="hy-num" data-testid={`order-line-${l().id}-qty`}>
            ×{l().qty}
          </span>
        }
      >
        <Stepper
          label={l().name}
          value={l().qty}
          min={0}
          data-testid={`order-line-${l().id}-stepper`}
          onChange={(q) => (q === 0 ? props.onRemove?.() : props.onQtyChange?.(q))}
        />
      </Show>
      <span class="hy-num hy-order-line__total">{formatMoney(l().totalPaise)}</span>
      <Show when={l().state === "draft" && props.onRemove}>
        <button
          type="button"
          class="hy-order-line__action"
          aria-label={t("ui.order.remove_line", { name: l().name })}
          data-testid={`order-line-${l().id}-remove`}
          onClick={() => props.onRemove?.()}
        >
          ×
        </button>
      </Show>
      <Show when={l().state === "sent" && props.onCancel}>
        <button
          type="button"
          class="hy-order-line__action"
          aria-label={t("ui.order.line_menu", { name: l().name })}
          aria-expanded={menu() ? "true" : "false"}
          data-testid={`order-line-${l().id}-menu`}
          onClick={() => setMenu(!menu())}
        >
          <Icon name="more" />
        </button>
      </Show>
    </li>
  );
}

/** Order lines with the total. Totals are computed by the app's domain code and displayed here. */
export function OrderPanel(props: {
  label: string;
  lines: OrderLineData[];
  totalPaise: number;
  /** Already-translated heading ("Bill 2"), so the target of the next tap is visible. */
  title?: string;
  /** Totals block above the total; it stays pinned while the lines scroll. */
  totals?: OrderTotalRow[];
  selectedId?: string | undefined;
  /** Extra content that scrolls with the lines. */
  extra?: JSX.Element;
  /** Shown when there are no lines. */
  empty?: JSX.Element;
  onQtyChange?: (id: string, qty: number) => void;
  onRemove?: (id: string) => void;
  /** Opens "Cancel item" for a sent line. */
  onCancel?: (id: string) => void;
  /** Slot for the primary actions (Send, Pay). */
  actions?: JSX.Element;
}): JSX.Element {
  const { t } = useI18n();
  return (
    <section class="hy-order-panel" aria-label={props.label} data-testid="order-panel">
      <Show when={props.title}>
        <h2 class="hy-order-panel__title" data-testid="order-panel-title">
          {props.title}
        </h2>
      </Show>
      <div class="hy-order-panel__scroll">
        <Show when={props.lines.length > 0} fallback={props.empty}>
          <ul class="hy-order-lines">
            <For each={props.lines}>
              {(line) => (
                <OrderLine
                  line={line}
                  selected={props.selectedId === line.id}
                  onQtyChange={props.onQtyChange ? (q) => props.onQtyChange?.(line.id, q) : undefined}
                  onRemove={props.onRemove ? () => props.onRemove?.(line.id) : undefined}
                  onCancel={props.onCancel ? () => props.onCancel?.(line.id) : undefined}
                />
              )}
            </For>
          </ul>
        </Show>
        {props.extra}
      </div>
      <Show when={props.totals?.length}>
        <dl class="hy-breakdown" data-testid="order-totals">
          <For each={props.totals}>
            {(r) => (
              <div class="hy-breakdown__row" data-testid={`order-total-${r.id}`}>
                <dt>{r.label}</dt>
                <dd class="hy-num">
                  {formatMoney(r.amountPaise)}
                  <Show when={r.onRemove}>
                    <button
                      type="button"
                      class="hy-order-panel__remove"
                      aria-label={r.removeLabel}
                      data-testid={`order-total-${r.id}-remove`}
                      onClick={() => r.onRemove?.()}
                    >
                      ×
                    </button>
                  </Show>
                </dd>
              </div>
            )}
          </For>
        </dl>
      </Show>
      <div class="hy-order-panel__total">
        <span>{t("ui.order.total")}</span>
        <span class="hy-num hy-order-panel__amount" data-testid="order-total">
          {formatMoney(props.totalPaise)}
        </span>
      </div>
      <Show when={props.actions}>
        <div class="hy-order-panel__actions">{props.actions}</div>
      </Show>
    </section>
  );
}

/** Required reason picker for void, discount, refund. Reasons are outlet-defined. */
export function ReasonChips(props: {
  label: string;
  reasons: { id: string; label: string }[];
  selected: string | undefined;
  onSelect: (id: string) => void;
}): JSX.Element {
  const options = (): SegmentOption[] =>
    props.reasons.map((r) => ({ id: r.id, label: r.label, "data-testid": `reason-${r.id}` }));
  return (
    <div class="hy-reasons">
      <span class="hy-reasons__label" aria-hidden="true">
        {props.label}
      </span>
      <SegmentedControl
        label={props.label}
        options={options()}
        selected={props.selected}
        onSelect={props.onSelect}
        wrap
        data-testid="reason-chips"
      />
    </div>
  );
}

export type SelectableLine = { id: string; label: string; qty: number };

/** Pick lines and a partial quantity of each (split, move, credit). `selection` maps line id to chosen qty. */
export function LineSelectList(props: {
  label: string;
  lines: SelectableLine[];
  selection: Readonly<Record<string, number>>;
  onChange: (selection: Record<string, number>) => void;
}): JSX.Element {
  const set = (id: string, qty: number) => {
    const next = { ...props.selection };
    if (qty <= 0) delete next[id];
    else next[id] = qty;
    props.onChange(next);
  };
  return (
    <ul class="hy-line-select" aria-label={props.label} data-testid="line-select">
      <For each={props.lines}>
        {(line) => {
          const chosen = () => props.selection[line.id] ?? 0;
          return (
            <li class="hy-line-select__row">
              <CheckRow
                label={line.label}
                hint={`×${line.qty}`}
                checked={chosen() > 0}
                data-testid={`line-select-${line.id}`}
                onChange={(on) => set(line.id, on ? line.qty : 0)}
              />
              <Show when={chosen() > 0 && line.qty > 1}>
                <Stepper
                  label={line.label}
                  value={chosen()}
                  min={1}
                  max={line.qty}
                  data-testid={`line-select-${line.id}-qty`}
                  onChange={(q) => set(line.id, q)}
                />
              </Show>
            </li>
          );
        }}
      </For>
    </ul>
  );
}
