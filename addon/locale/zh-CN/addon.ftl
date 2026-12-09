startup-begin = 引用计数正在加载
startup-finish = 引用计数已就绪
startup-progress = [{ $percent }%] { $message }
menuitem-label = 引用计数: 帮助工具样例
menupopup-label = 引用计数: 弹出菜单
menuitem-submenulabel = 引用计数
menuitem-filemenulabel = 引用计数: 文件菜单
menuitem-update-citation-tallies =
    .label = 更新引用计数
menuitem-update-all-sources =
    .label = 全部来源
menuitem-update-crossref =
    .label = 从 Crossref 更新
menuitem-update-inspire =
    .label = 从 INSPIRE 更新
menuitem-update-semanticscholar =
    .label = 从 SemanticScholar 更新
menuitem-update-openalex =
    .label = 从 OpenAlex 更新
menuitem-update-avgcite =
    .label = 更新年均引用
menuitem-retally-outdated-citations =
    .label = 重新统计过期引用
prefs-title = 引用计数
prefs-table-title = 标题
prefs-table-detail = 详情

# Progress window messages
progress-getting-citation-tallies = 正在获取引用计数
progress-getting-avgcite = 正在计算年均引用
progress-no-valid-items = 未选择有效的项目来更新引用计数。
progress-items-updated = 已为 { $count } 个项目更新了引用计数。
progress-avgcite-updated = 已为 { $count } 个项目更新了年均引用。
progress-item-counter = 项目 { $current } / { $total }
progress-saving-counter = 正在保存第 { $current } / { $total } 个项目
progress-step-preparing = 正在准备查询…
progress-step-querying = 正在等待 { $displayName } 返回结果…
progress-step-rate-limit = 触发速率限制，等待 { $seconds } 秒后查询 { $displayName }…
progress-step-saving = 正在写入条目…
progress-step-avgcite-reading = 正在读取条目中的引用数据…
progress-step-failed = { $source } 失败：{ $reason }
progress-failures-detail = 有 { $count } 个来源查询失败，详细原因见单独窗口。
progress-avgcite-up-to-date = 已有 { $count } 个项目的年均引用是最新值，无需重复写入。
progress-avgcite-failed-detail = 有 { $count } 个项目被跳过或写入失败，详细原因见单独窗口。

# 年均引用：逐条原因
avgcite-skip-no-citation-data = Extra 中没有可识别的引用记录（支持 “Citations: N (来源) [日期]” 和 “Citation Count: N (来源) [日期]”）
avgcite-skip-no-publication-date = 条目的“日期”字段里没有可用的年份
avgcite-skip-invalid-value = 计算结果不是有效数字，未写入
avgcite-skip-already-up-to-date = Extra 中已存在完全相同的记录
avgcite-skip-not-editable = 条目位于只读库中，无法修改
avgcite-skip-save-failed = 写入失败：{ $detail }

# 年均引用：跳过原因报告
avgcite-report-window-title = 年均引用：未更新的条目
avgcite-report-title = 年均引用：未更新的条目
avgcite-report-summary = 有 { $count } 个项目未更新
avgcite-report-hint = 每行列出条目以及未能更新的具体原因。

# 引用查询失败详情
failure-report-window-title = 引用查询失败详情
failure-report-title = 引用查询失败详情
failure-report-summary = 共 { $count } 次查询失败
failure-report-hint = 每行列出条目、来源、结果以及查询返回的具体原因。
failure-report-column-item = 条目
failure-report-column-source = 来源
failure-report-column-status = 结果
failure-report-column-reason = 原因
failure-report-status-not-found = 未找到
failure-report-status-api-error = 接口错误
failure-report-status-no-identifier = 无标识符
failure-report-status-rate-limited = 触发速率限制
failure-report-status-backoff = 退避跳过
failure-report-status-item-error = 条目错误

# Auto-update messages
auto-update-title = { $addonName } - 自动更新中 (点击隐藏)
auto-update-scanning = 正在扫描库中的过期引用…
auto-update-none = 所有引用计数均为最新。
auto-update-updating-outdated = 正在更新 { $count } 个过期引用...
auto-update-updating-item = 正在更新项目 { $current } / { $total }
auto-update-connection-retry = 连接问题，正在重试... ({ $current }/{ $max })
auto-update-connection-error = 网络连接不可用。
auto-update-stopped = 自动更新已停止：{ $error }
auto-update-completed = 自动更新完成：{ $updated }/{ $total } 个项目已更新

# Database display names
database-crossref = Crossref
database-inspire = INSPIRE
database-semanticscholar = SemanticScholar
database-openalex = OpenAlex
database-avgcite = 年均引用

# Column and tooltip
column-citations = 引用
column-fwci = FWCI
column-avgcite = 年均引用
tooltip-citation-tallies = { $displayName }：{ $count }