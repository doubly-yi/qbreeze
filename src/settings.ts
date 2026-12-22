import { changes, type QSettings } from './api.ts'

export const shareSettingKeys = [
  'max_ratio_act',
  'max_ratio',
  'max_ratio_enabled',
  'max_seeding_time',
  'max_seeding_time_enabled',
  'max_inactive_seeding_time',
  'max_inactive_seeding_time_enabled',
]
export function shareRemovalNotice(action: unknown) {
  if (action === 3 || action === 'RemoveWithContent')
    return '达到限制时，qB 会自动移除任务并删除硬盘文件。已达标的任务可能立即执行。'
  if (action === 1 || action === 'Remove')
    return '达到限制时，qB 会自动移除任务并保留硬盘文件。已达标的任务可能立即执行。'
  return ''
}

export const catalog: Record<string, Record<string, string>> = {
  下载: {
    torrent_content_layout: '内容布局',
    add_to_top_of_queue: '新任务加入队首',
    add_stopped_enabled: '添加后保持停止',
    torrent_stop_condition: '停止条件',
    merge_trackers: '重复添加时合并 Tracker',
    auto_delete_mode: '自动删除源种子文件',
    preallocate_all: '预分配磁盘空间',
    incomplete_files_ext: '未完成的文件添加 .!qB 后缀',
    use_unwanted_folder: '未选择的文件放入 .unwanted 目录',
    save_path: '默认保存路径',
    temp_path_enabled: '将未完成文件保存在独立目录',
    temp_path: '未完成文件目录',
    auto_tmm_enabled: '默认自动管理种子',
    torrent_changed_tmm_enabled: '更改任务分类时保持自动管理',
    save_path_changed_tmm_enabled: '更改默认路径时保持自动管理',
    category_changed_tmm_enabled: '更改分类路径时保持自动管理',
    use_category_paths_in_manual_mode: '手动模式使用分类路径',
    export_dir: '复制种子文件到',
    export_dir_fin: '完成后复制种子文件到',
    scan_dirs: '监视目录',
    excluded_file_names_enabled: '排除匹配的文件',
    excluded_file_names: '排除规则，每行一项',
    confirm_torrent_deletion: 'qB 原生界面移除前确认',
    delete_torrent_content_files: '移除任务时默认删除硬盘文件',
    torrent_content_remove_option: '删除文件方式',
  },
  连接: {
    bittorrent_protocol: '传输协议',
    listen_port: '监听端口',
    random_port: '每次启动使用随机端口',
    upnp: '使用 UPnP / NAT-PMP 转发端口',
    ssl_enabled: '启用 SSL 种子',
    ssl_listen_port: 'SSL 监听端口',
    max_connec: '最大连接数',
    max_connec_per_torrent: '每个任务的最大连接数',
    max_uploads: '最大上传槽数',
    max_uploads_per_torrent: '每个任务的上传槽数',
    ip_filter_enabled: '启用 IP 过滤',
    ip_filter_path: 'IP 过滤文件路径',
    ip_filter_trackers: '对 Tracker 也应用 IP 过滤',
    banned_IPs: '封禁的 IP 地址',
  },
  速度: {
    dl_limit: '下载限速 · KiB/s',
    up_limit: '上传限速 · KiB/s',
    alt_dl_limit: '备用下载限速 · KiB/s',
    alt_up_limit: '备用上传限速 · KiB/s',
    limit_utp_rate: '限制 μTP 连接',
    limit_tcp_overhead: '计入传输协议开销',
    limit_lan_peers: '限制局域网用户',
    scheduler_enabled: '定时启用备用限速',
    schedule_from_hour: '开始小时',
    schedule_from_min: '开始分钟',
    schedule_to_hour: '结束小时',
    schedule_to_min: '结束分钟',
    scheduler_days: '启用周期',
  },
  种子与队列: {
    dht: '启用 DHT',
    pex: '启用用户交换 PeX',
    lsd: '启用本地用户发现 LSD',
    encryption: '连接加密',
    anonymous_mode: '匿名模式',
    max_active_checking_torrents: '同时校验的任务数',
    queueing_enabled: '启用队列管理',
    max_active_downloads: '最大活动下载数',
    max_active_uploads: '最大活动上传数',
    max_active_torrents: '最大活动任务数',
    dont_count_slow_torrents: '不计入慢速任务',
    slow_torrent_dl_rate_threshold: '慢速下载阈值 · KiB/s',
    slow_torrent_ul_rate_threshold: '慢速上传阈值 · KiB/s',
    slow_torrent_inactive_timer: '慢速判定时间 · 秒',
    max_ratio_enabled: '启用分享率上限',
    max_ratio: '最大分享率',
    max_seeding_time_enabled: '限制做种时长',
    max_seeding_time: '最长做种时间 · 分钟',
    max_inactive_seeding_time_enabled: '限制非活跃做种时长',
    max_inactive_seeding_time: '最长非活跃时间 · 分钟',
    max_ratio_act: '达到限制后的动作',
    add_trackers_enabled: '自动为新任务添加 Tracker',
    add_trackers: '附加 Tracker 列表',
    add_trackers_from_url_enabled: '从网址加载 Tracker',
    add_trackers_url: 'Tracker 列表网址',
    add_trackers_url_list: '已拉取的 Tracker 列表',
  },
  RSS: {
    rss_processing_enabled: '处理 RSS 订阅',
    rss_refresh_interval: '刷新间隔 · 分钟',
    rss_fetch_delay: '请求间隔 · 秒',
    rss_max_articles_per_feed: '每个订阅的最大文章数',
    rss_auto_downloading_enabled: '启用 RSS 自动下载',
    rss_download_repack_proper_episodes: '重新下载 REPACK 或 PROPER 版本',
    rss_smart_episode_filters: '智能剧集过滤规则',
  },
  '代理与 I2P': {
    proxy_type: '代理类型',
    proxy_ip: '代理主机',
    proxy_port: '代理端口',
    proxy_auth_enabled: '使用认证',
    proxy_username: '代理用户名',
    proxy_password: '代理密码',
    proxy_hostname_lookup: '通过代理解析域名',
    proxy_bittorrent: 'BitTorrent 使用代理',
    proxy_peer_connections: '用户连接使用代理',
    proxy_rss: 'RSS 使用代理',
    proxy_misc: '其他服务使用代理',
    i2p_enabled: '启用 I2P',
    i2p_address: 'I2P 地址',
    i2p_port: 'I2P 端口',
    i2p_mixed_mode: '允许混合模式',
    i2p_inbound_quantity: '入站隧道数',
    i2p_outbound_quantity: '出站隧道数',
    i2p_inbound_length: '入站隧道长度',
    i2p_outbound_length: '出站隧道长度',
  },
  WebUI: {
    web_ui_address: 'WebUI 监听地址',
    web_ui_port: 'WebUI 端口',
    web_ui_upnp: '自动转发 WebUI 端口',
    use_https: '使用 HTTPS',
    web_ui_https_cert_path: 'HTTPS 证书路径',
    web_ui_https_key_path: 'HTTPS 私钥路径',
    web_ui_username: 'WebUI 用户名',
    web_ui_max_auth_fail_count: '最大登录失败次数',
    web_ui_ban_duration: '封禁时长 · 秒',
    web_ui_session_timeout: '会话超时 · 秒',
    bypass_local_auth: '本机访问绕过认证',
    bypass_auth_subnet_whitelist_enabled: '白名单子网绕过认证',
    bypass_auth_subnet_whitelist: '认证白名单',
    web_ui_api_key: 'API 密钥',
    alternative_webui_enabled: '使用替代 WebUI',
    alternative_webui_path: '替代 WebUI 根目录',
    web_ui_clickjacking_protection_enabled: '防止点击劫持',
    web_ui_csrf_protection_enabled: '跨站请求伪造防护',
    web_ui_secure_cookie_enabled: '仅使用安全 Cookie',
    web_ui_host_header_validation_enabled: '验证 Host 请求头',
    web_ui_domain_list: '允许的域名',
    web_ui_use_custom_http_headers_enabled: '使用自定义 HTTP 响应头',
    web_ui_custom_http_headers: '自定义响应头',
    web_ui_reverse_proxy_enabled: '启用反向代理支持',
    web_ui_reverse_proxies_list: '受信任反向代理',
    dyndns_enabled: '更新动态域名',
    dyndns_service: '动态域名服务',
    dyndns_domain: '动态域名',
    dyndns_username: '动态域名账户',
    dyndns_password: '动态域名密码',
  },
  行为与日志: {
    app_instance_name: '实例名称',
    locale: 'qB 语言',
    performance_warning: '性能警告',
    status_bar_external_ip: '原生状态栏显示外部 IP',
    confirm_torrent_recheck: '原生界面校验前确认',
    refresh_interval: '刷新间隔 · 毫秒',
    resolve_peer_host_names: '解析用户主机名',
    resolve_peer_countries: '解析用户所在国家或地区',
    file_log_enabled: '保存日志文件',
    file_log_path: '日志目录',
    file_log_backup_enabled: '备份日志',
    file_log_max_size: '日志大小限制 · KiB',
    file_log_delete_old: '删除旧日志',
    file_log_age: '保留时长',
    file_log_age_type: '保留单位',
  },
  通知与外部程序: {
    mail_notification_enabled: '下载完成时发送邮件',
    mail_notification_sender: '发件人',
    mail_notification_email: '收件人',
    mail_notification_smtp: 'SMTP 服务器',
    mail_notification_ssl_enabled: '邮件启用 SSL',
    mail_notification_auth_enabled: '邮件服务器需要认证',
    mail_notification_username: '邮件用户名',
    mail_notification_password: '邮件密码',
    autorun_on_torrent_added_enabled: '添加后运行程序',
    autorun_on_torrent_added_program: '添加时执行的命令',
    autorun_enabled: '完成后运行程序',
    autorun_program: '完成时执行的命令',
    python_executable_path: 'Python 可执行文件',
  },
  高级: {
    resume_data_storage_type: '续传数据存储方式',
    memory_working_set_limit: '进程内存限制 · MiB',
    current_network_interface: '网络接口',
    current_interface_name: '接口名称',
    current_interface_address: '绑定 IP 地址',
    save_resume_data_interval: '保存续传数据间隔 · 分钟',
    save_statistics_interval: '保存统计数据间隔 · 分钟',
    torrent_file_size_limit: '种子文件大小上限 · MiB',
    recheck_completed_torrents: '下载完成后重新校验',
    reannounce_when_address_changed: '地址改变后重新汇报',
    enable_embedded_tracker: '启用内置 Tracker',
    embedded_tracker_port: '内置 Tracker 端口',
    embedded_tracker_port_forwarding: '转发内置 Tracker 端口',
    mark_of_the_web: '为文件添加网络来源标记',
    ignore_ssl_errors: '忽略 SSL 错误',
    bdecode_depth_limit: 'Bencode 深度限制',
    bdecode_token_limit: 'Bencode 标记数限制',
    async_io_threads: '异步 I/O 线程数',
    hashing_threads: '哈希校验线程数',
    file_pool_size: '文件池大小',
    checking_memory_use: '校验内存 · MiB',
    disk_cache: '磁盘缓存 · MiB',
    disk_cache_ttl: '磁盘缓存有效期 · 秒',
    disk_queue_size: '磁盘队列大小 · KiB',
    disk_io_type: '磁盘 I/O 类型',
    disk_io_read_mode: '磁盘读取模式',
    disk_io_write_mode: '磁盘写入模式',
    enable_coalesce_read_write: '合并读写请求',
    enable_piece_extent_affinity: '启用分片区段亲和性',
    enable_upload_suggestions: '建议用户下载缓存分片',
    send_buffer_watermark: '发送缓冲区高水位 · KiB',
    send_buffer_low_watermark: '发送缓冲区低水位 · KiB',
    send_buffer_watermark_factor: '发送缓冲区系数 · %',
    connection_speed: '每秒发起连接数',
    socket_send_buffer_size: '套接字发送缓冲区 · KiB',
    socket_receive_buffer_size: '套接字接收缓冲区 · KiB',
    socket_backlog_size: '监听队列长度',
    outgoing_ports_min: '出站起始端口',
    outgoing_ports_max: '出站结束端口',
    upnp_lease_duration: 'UPnP 租期 · 秒',
    peer_tos: '连接服务类型 ToS',
    utp_tcp_mixed_mode: 'μTP 与 TCP 混合策略',
    hostname_cache_ttl: '主机名缓存时间 · 秒',
    idn_support_enabled: '国际化域名支持',
    enable_multi_connections_from_same_ip: '允许同一 IP 多连接',
    validate_https_tracker_certificate: '验证 HTTPS Tracker 证书',
    ssrf_mitigation: '防范服务端请求伪造',
    block_peers_on_privileged_ports: '屏蔽特权端口上的用户',
    upload_slots_behavior: '上传槽位策略',
    upload_choking_algorithm: '做种上传调度算法',
    announce_to_all_trackers: '向每层的所有 Tracker 汇报',
    announce_to_all_tiers: '向所有层级汇报',
    announce_ip: '汇报 IP 地址',
    announce_port: '汇报端口',
    max_concurrent_http_announces: '最大并发 HTTP 汇报数',
    stop_tracker_timeout: '停止汇报超时 · 秒',
    peer_turnover: '用户更替率 · %',
    peer_turnover_cutoff: '用户更替阈值 · %',
    peer_turnover_interval: '用户更替间隔 · 秒',
    request_queue_size: '单用户最大待处理请求',
    dht_bootstrap_nodes: 'DHT 引导节点',
  },
}
const locked = new Set([
  'autorun_enabled',
  'autorun_program',
  'autorun_on_torrent_added_enabled',
  'autorun_on_torrent_added_program',
  'python_executable_path',
  'web_ui_api_key',
  'current_interface_name',
  'add_trackers_url_list',
  'bypass_local_auth',
  'bypass_auth_subnet_whitelist_enabled',
  'bypass_auth_subnet_whitelist',
  'web_ui_csrf_protection_enabled',
  'web_ui_clickjacking_protection_enabled',
  'web_ui_host_header_validation_enabled',
  'web_ui_use_custom_http_headers_enabled',
  'web_ui_custom_http_headers',
  'ignore_ssl_errors',
  'ssrf_mitigation',
  'validate_https_tracker_certificate',
])
export const hidden = new Set([
  'web_ui_api_key',
  'autorun_program',
  'autorun_on_torrent_added_program',
  'python_executable_path',
  'web_ui_custom_http_headers',
])
export const secrets = new Set(['proxy_password', 'mail_notification_password', 'dyndns_password'])
export const multiline = new Set([
  'banned_IPs',
  'excluded_file_names',
  'add_trackers',
  'rss_smart_episode_filters',
  'web_ui_reverse_proxies_list',
  'dht_bootstrap_nodes',
])
export const divisors: Record<string, number> = {
  dl_limit: 1024,
  up_limit: 1024,
  alt_dl_limit: 1024,
  alt_up_limit: 1024,
  disk_queue_size: 1024,
  torrent_file_size_limit: 1048576,
  socket_send_buffer_size: 1024,
  socket_receive_buffer_size: 1024,
}
export const settings = Object.entries(catalog).flatMap(([group, fields]) =>
  Object.entries(fields).map(([key, label]) => ({ key, label, group, readonly: locked.has(key) })),
)
export const choices: Record<string, Record<string, string>> = {
  file_log_age_type: { 0: '天', 1: '月', 2: '年' },
  torrent_content_layout: { Original: '原始布局', Subfolder: '创建子目录', NoSubfolder: '不创建子目录' },
  torrent_stop_condition: { None: '无', MetadataReceived: '获取元数据后', FilesChecked: '完成校验后' },
  auto_delete_mode: { 0: '保留', 1: '删除' },
  torrent_content_remove_option: { Delete: '直接删除', MoveToTrash: '移至回收站' },
  proxy_type: { None: '无', SOCKS4: 'SOCKS4', SOCKS5: 'SOCKS5', HTTP: 'HTTP' },
  bittorrent_protocol: { 0: 'TCP 和 μTP', 1: 'TCP', 2: 'μTP' },
  scheduler_days: {
    0: '每天',
    1: '工作日',
    2: '周末',
    3: '周一',
    4: '周二',
    5: '周三',
    6: '周四',
    7: '周五',
    8: '周六',
    9: '周日',
  },
  encryption: { 0: '允许加密', 1: '强制加密', 2: '禁用加密' },
  max_ratio_act: { 0: '停止', 1: '移除', 2: '超级做种', 3: '移除并删除文件' },
  dyndns_service: { 0: 'DynDNS', 1: 'NO-IP' },
  resume_data_storage_type: { Legacy: '传统文件', SQLite: 'SQLite' },
  disk_io_type: { 0: '默认', 1: '内存映射', 2: 'POSIX', 3: 'pread / pwrite' },
  disk_io_read_mode: { 0: '禁用系统缓存', 1: '使用系统缓存' },
  disk_io_write_mode: { 0: '禁用系统缓存', 1: '使用系统缓存', 2: '直写' },
  utp_tcp_mixed_mode: { 0: 'TCP 优先', 1: '按用户数分配' },
  upload_slots_behavior: { 0: '固定槽位', 1: '按上传速率分配' },
  upload_choking_algorithm: { 0: '轮询', 1: '最快上传', 2: '反吸血' },
}
export function settingsDraft(original: QSettings) {
  const values: QSettings = {}
  for (const { key } of settings) {
    if (!Object.hasOwn(original, key)) continue
    if (hidden.has(key) || secrets.has(key)) {
      values[key] = ''
      continue
    }
    values[key] = divisors[key] ? original[key] / divisors[key] : JSON.parse(JSON.stringify(original[key]))
  }
  return values
}
const keys = settings.filter((s) => !s.readonly).map((s) => s.key)
export function diffSettings(original: QSettings, draft: QSettings) {
  const edit = { ...draft }
  for (const { key: k, label, readonly } of settings) {
    if (readonly || !Object.hasOwn(original, k) || !Object.hasOwn(edit, k)) continue
    const val = edit[k]
    if (secrets.has(k) && !val) {
      delete edit[k]
      continue
    }
    if (typeof original[k] === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) throw new Error('请检查' + label)
      if (divisors[k]) edit[k] = Math.round(val * divisors[k])
      if (edit[k] === original[k]) continue
      if (k !== 'max_ratio' && !Number.isInteger(edit[k])) throw new Error(label + '应为整数')
      if (k.endsWith('_hour') && (val < 0 || val > 23)) throw new Error(label + '应在 0 到 23 之间')
      if (k.startsWith('schedule_') && k.endsWith('_min') && (val < 0 || val > 59))
        throw new Error(label + '应在 0 到 59 之间')
      if (
        (k.endsWith('_port') || k.startsWith('outgoing_ports_')) &&
        (val < 0 || val > 65535 || (k === 'web_ui_port' && !val))
      )
        throw new Error('请检查' + label)
      if (k === 'refresh_interval' && val < 500) throw new Error('刷新间隔应至少为 500 毫秒')
      if (divisors[k] && val < 0) throw new Error(label + '不能小于 0')
    }
  }
  if (
    typeof edit.alternative_webui_path === 'string' &&
    edit.alternative_webui_path !== original.alternative_webui_path
  )
    edit.alternative_webui_path = edit.alternative_webui_path.trim().replace(/[\\/]+$/, '')
  const result = changes(original, edit, keys)
  for (const prefix of ['schedule_from', 'schedule_to']) {
    if (prefix + '_hour' in result || prefix + '_min' in result) {
      result[prefix + '_hour'] = edit[prefix + '_hour']
      result[prefix + '_min'] = edit[prefix + '_min']
    }
  }
  for (const key of ['max_ratio', 'max_seeding_time', 'max_inactive_seeding_time']) {
    const enabled = key + '_enabled'
    if (!(key in result || enabled in result)) continue
    if (!edit[enabled]) {
      delete result[key]
      continue
    }
    if (!(edit[key] >= 0)) throw new Error(key === 'max_ratio' ? '请输入非负分享率' : '请输入非负分钟数')
    result[key] = edit[key]
  }
  if (
    (result.alternative_webui_enabled || Object.hasOwn(result, 'alternative_webui_path')) &&
    edit.alternative_webui_enabled &&
    !edit.alternative_webui_path?.trim()
  )
    throw new Error('请填写替代 WebUI 路径')
  return result
}
export function conflicts(original: QSettings, patch: QSettings, current: QSettings) {
  return Object.keys(patch).filter(
    (k) =>
      JSON.stringify(original[k]) !== JSON.stringify(current[k]) &&
      JSON.stringify(patch[k]) !== JSON.stringify(current[k]),
  )
}
