export async function copyText(value: string) {
  try {
    if (navigator.clipboard && isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    /* Try the legacy selection API on a local HTTP deployment. */
  }
  const tmp = document.createElement('textarea')
  tmp.style.cssText = 'position:fixed;top:0;left:-999px;font-size:16px'
  tmp.readOnly = true
  tmp.value = value
  document.body.appendChild(tmp)
  const focus = document.activeElement as HTMLElement | null
  try {
    tmp.focus()
    tmp.select()
    tmp.setSelectionRange(0, value.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    tmp.remove()
    focus?.focus({ preventScroll: true })
  }
}
