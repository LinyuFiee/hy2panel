import { Activity, Gauge, ServerCog, Settings2, Wrench } from '@lucide/vue'

export const DEFAULT_SECTION = 'overview'

// Four workspaces share one navigation; node editing belongs to device access.
export const NAV_ITEMS = Object.freeze([
  {
    id: 'traffic',
    label: '流量',
    shortLabel: '流量',
    title: '流量观测',
    description: '按协议归属的实时速率与历史',
    icon: Gauge
  },
  {
    id: 'overview',
    label: '接入',
    shortLabel: '接入',
    title: '设备接入',
    description: '订阅与协议线路',
    icon: Activity
  },
  {
    id: 'maintenance',
    label: '维护',
    shortLabel: '维护',
    title: '维护与诊断',
    description: '自检、日志与故障恢复',
    icon: Wrench
  },
  {
    id: 'settings',
    label: '设置',
    shortLabel: '设置',
    title: '设置',
    description: '版本、网络与安全',
    icon: Settings2
  },
  {
    id: 'nodes',
    label: '线路设置',
    shortLabel: '线路',
    title: '线路设置',
    description: '编辑 Reality 与 Hysteria2 的接入参数',
    detail: true,
    parent: 'overview',
    icon: ServerCog
  }
])

export const NAV_PRIMARY = Object.freeze(NAV_ITEMS.filter(item => !item.detail))

const SECTION_IDS = new Set(NAV_ITEMS.map(item => item.id))

export function normalizeSection(value) {
  const section = String(value || '').trim().replace(/^#\/?/, '').split(/[/?&]/, 1)[0].toLowerCase()
  return SECTION_IDS.has(section) ? section : DEFAULT_SECTION
}

export function sectionFromHash(hash = '') {
  return normalizeSection(hash)
}

export function hashForSection(section) {
  return `#/${normalizeSection(section)}`
}

export function findNavItem(section) {
  return NAV_ITEMS.find(item => item.id === normalizeSection(section)) || NAV_ITEMS[0]
}
