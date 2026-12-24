import { computed, ref } from 'vue'
import { version } from '../package.json'

const endpoint = 'https://api.github.com/repos/doubly-yi/qbreeze/releases/latest'
const validTag = (tag: unknown): tag is string =>
  typeof tag === 'string' && /^v?\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(tag)

const tag = ref('')
const failed = ref(false)
export const checking = ref(false)
export const availableUpdate = computed(() => {
  if (!tag.value) return ''
  const current = version.split('.').map(Number)
  const latest = tag.value.replace(/^v/, '').split('.').map(Number)
  const i = latest.findIndex((part, index) => part !== current[index])
  return i >= 0 && latest[i] > current[i] ? tag.value : ''
})

export const checkMessage = computed(() => {
  if (checking.value) return '正在检查…'
  if (failed.value) return '检查失败，请稍后重试'
  if (!tag.value) return '尚未检查'
  return availableUpdate.value ? '' : '已是最新版本'
})

export async function checkUpdates() {
  if (checking.value) return
  checking.value = true
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(endpoint, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error()
    const release = await response.json()
    if (release.draft || release.prerelease || !validTag(release.tag_name)) throw new Error()
    tag.value = release.tag_name
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    clearTimeout(timeout)
    checking.value = false
  }
}
