export type ChoiceValue = string | number | boolean | null | undefined
export type Item<V extends ChoiceValue = ChoiceValue> = readonly [value: V, label: string]

export function numericItems(data: Record<number, string>): Item<number>[] {
  return Object.entries(data).map(([k, label]) => [Number(k), label])
}
export function namedItems(data: Iterable<string>): Item<string>[] {
  return Array.from(data, (name) => [name, name])
}

// An open listbox consumes Back before the containing page. No history entry per option.
let dismiss: (() => void) | undefined
export function closeChoice() {
  if (!dismiss) return false
  dismiss()
  return true
}
export function ownChoice(close: () => void) {
  closeChoice()
  dismiss = close
  return () => {
    if (dismiss === close) dismiss = undefined
  }
}
