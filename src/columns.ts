import {
  date,
  duration,
  eta,
  field,
  fraction,
  percent,
  size,
  speed,
  type Aliases,
  type Torrent,
} from './model.ts'

export const columns: Record<string, string> = {
  name: '任务名称',
  tracker: '站点',
  size: '大小',
  state: '状态',
  progress: '进度',
  dlspeed: '下载速度',
  upspeed: '上传速度',
  uploaded: '累计上传',
  ratio: '分享率',
  added_on: '添加时间',
  eta: '剩余时间',
  category: '分类',
  tags: '标签',
  num_seeds: '做种者',
  num_leechs: '用户',
  num_complete: '总做种者',
  num_incomplete: '总下载者',
  priority: '队列位置',
  total_size: '总大小',
  completed: '已完成大小',
  amount_left: '剩余大小',
  downloaded: '累计下载',
  uploaded_session: '会话上传',
  downloaded_session: '会话下载',
  total_wasted: '浪费流量',
  global_speed: '合计速度',
  global_volume: '合计传输量',
  avg_download_speed: '平均下载速度',
  avg_upload_speed: '平均上传速度',
  completion_on: '完成时间',
  seeding_time: '做种时长',
  time_active: '活跃时长',
  last_activity: '最后活跃',
  availability: '可用性',
  seen_complete: '最后完整可见',
  popularity: '受欢迎程度',
  reannounce: '下次汇报',
  trackers_count: 'Tracker 数',
  sites: '全部站点',
  connections_count: '连接数',
  connections_limit: '连接上限',
  dl_limit: '下载限速',
  up_limit: '上传限速',
  ratio_limit: '分享率限制',
  max_ratio: '实际分享率限制',
  seeding_time_limit: '做种时长限制',
  max_seeding_time: '实际做种时长限制',
  inactive_seeding_time_limit: '非活跃时长限制',
  max_inactive_seeding_time: '实际非活跃限制',
  share_limit_action: '达限后动作',
  save_path: '保存路径',
  download_path: '下载路径',
  content_path: '内容路径',
  root_path: '根路径',
  basename_save_path: '保存目录',
  basename_download_path: '下载目录',
  basename_content_path: '内容名称',
  auto_tmm: '自动管理',
  force_start: '强制启动',
  seq_dl: '顺序下载',
  f_l_piece_prio: '首尾块优先',
  super_seeding: '超级做种',
  private: '私有种子',
  has_metadata: '已有元数据',
  truncated_hash: '短哈希',
  hash: '任务哈希',
  infohash_v1: '信息哈希 v1',
  infohash_v2: '信息哈希 v2',
  created_by: '创建者',
  creation_date: '创建时间',
  comment: '注释',
  pieces_num: '分片总数',
  piece_size: '分片大小',
  pieces_have: '已有分片',
  has_tracker_warning: 'Tracker 警告',
  has_tracker_error: 'Tracker 错误',
  has_other_announce_error: '其他汇报错误',
}
export const defaultColumns = [
  'name',
  'tracker',
  'size',
  'state',
  'progress',
  'dlspeed',
  'upspeed',
  'uploaded',
  'ratio',
]
export const colWidths: Record<string, number> = {
  name: 221,
  tracker: 117,
  size: 88,
  state: 98,
  progress: 104,
  dlspeed: 104,
  upspeed: 104,
  uploaded: 100,
  ratio: 70,
  eta: 96,
  tags: 156,
  added_on: 150,
  completion_on: 150,
  last_activity: 150,
  seen_complete: 150,
  creation_date: 150,
  save_path: 205,
  download_path: 190,
  content_path: 240,
  root_path: 190,
  sites: 200,
  comment: 220,
  hash: 210,
  infohash_v1: 210,
  infohash_v2: 210,
}
export const shareActions: Record<string, string> = {
  Default: '沿用全局',
  Stop: '停止',
  Remove: '移除任务',
  RemoveWithContent: '移除并删除文件',
  EnableSuperSeeding: '开启超级做种',
}
export const priorityOptions: Record<number, string> = { 0: '不下载', 1: '普通', 6: '高', 7: '最高' }
export function format(t: Torrent, k: string, binary = false, aliases: Aliases = {}): string {
  const x = field(t, k, aliases)
  if (x === null || x === undefined || x === '') return '—'
  if (typeof x === 'boolean') return x ? '是' : '否'
  const n = Number(x)
  switch (k) {
    case 'progress':
      return percent(n)
    case 'added_on':
    case 'last_activity':
    case 'creation_date':
    case 'completion_on':
    case 'seen_complete':
      return date(n)
    case 'eta':
      return eta(n)
    case 'reannounce':
    case 'seeding_time':
    case 'time_active':
      return duration(n)
    case 'ratio':
    case 'availability':
    case 'popularity':
      return fraction(n)
    case 'num_seeds':
      return `${x} (${t.num_complete >= 0 ? t.num_complete : '—'})`
    case 'num_leechs':
      return `${x} (${t.num_incomplete >= 0 ? t.num_incomplete : '—'})`
    case 'priority':
    case 'num_complete':
    case 'num_incomplete':
      return n < 0 ? '—' : String(x)
    case 'max_ratio':
    case 'ratio_limit':
      return n === -2 ? '沿用全局' : n < 0 ? '不限' : fraction(n)
    case 'seeding_time_limit':
    case 'max_seeding_time':
    case 'inactive_seeding_time_limit':
    case 'max_inactive_seeding_time':
      return n === -2 ? '沿用全局' : n < 0 ? '不限' : duration(n * 60)
    case 'share_limit_action':
      return shareActions[String(x)] || String(x)
    case 'dl_limit':
    case 'up_limit':
      return n <= 0 ? '不限' : speed(n, binary)
    case 'connections_limit':
      return n <= 0 ? '不限' : String(n)
    case 'dlspeed':
    case 'upspeed':
    case 'avg_download_speed':
    case 'avg_upload_speed':
    case 'global_speed':
      return speed(n, binary)
    case 'size':
    case 'total_size':
    case 'completed':
    case 'amount_left':
    case 'uploaded':
    case 'downloaded':
    case 'uploaded_session':
    case 'downloaded_session':
    case 'total_wasted':
    case 'global_volume':
    case 'piece_size':
      return size(n, binary)
    default:
      return String(x)
  }
}
