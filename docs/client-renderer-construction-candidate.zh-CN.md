# Classic 客户端构造回滚候选

父 WinFish `85fd970b376ac15c1507d73c92ec69e61ffa3048`，父 PopLib `fd48b01fb4e9d33cd5c7b07fa340b63e6eff4e32`。
宿主捕获未返回的 CPU renderer 及 AppBase 输入安装清理异常，
记录阻塞门禁；预览同类构造错误亦进入既有保护状态。
预览 destroyAsync 结果在 try/await 内吸收（包括 then getter 抛错），
不得因异常 Promise assimilation 永久挂起退休门禁。
FramePresenter 在取得临时 effect canvas 后立即登记所有权，
先撤销引用和失效回调，再分别尝试 GL 纹理、VAO、program、
两次监听器、canvas DOM 与尺寸清理。shader 临时句柄独立删除。
确认清理成功的普通显示故障仍平滑回退；不确定释放通知绑定
当前会话，保留既有存档隔离并安全退役，不把失败描述为成功回退。
终止读取 presenter 释放错误历史，诊断白名单增加对应阶段。
hostInput 在辅助触控 UI 更新前发布关闭入口，abort 与辅助
dispose 独立尝试且幂等；旧宿主回调由本地 closed 状态失效。
AppBase 输入安装清理错误进入 input-init-cleanup 门禁。
不新增存档或玩法功能，不改变版本与默认渲染算法。
真实 Chromium Canvas2D 与 DOM fault injection 验收不等于真实 GPU；
FramePresenter 的 WebGL endpoint 为结构化替身。
本轮后建议结束非发布阻塞型外围优化，优先解决五项已知玩法门槛，
以完整原版证据和真实环境验收决定是否发布。
