# LM Studio 简体中文完整汉化包

> GitHub: [luotianhao21/lm-studio-chinese-package](https://github.com/luotianhao21/lm-studio-chinese-package) · Release: [v1.0.2](https://github.com/luotianhao21/lm-studio-chinese-package/releases/tag/v1.0.2)

版本 **1.0.2** · 适用 **LM Studio 0.4.30+2** · 生成时间 2026-12-07

> v1.0.2：补齐模型服务器页剩余英文，并处理对话页——输入框占位、思考耗时、模型参数面板、预设/系统提示词/推理/采样、插件安装与过滤等；模型服务器页覆盖模型信息、API 使用、模型/文件/量化/磁盘占用、API 模型标识符、本地服务器地址、信息/加载/推理页签、空闲 TTL、并行、卸载、cURL 示例等。
>
> v1.0.1：修复动态翻译调用 LM Studio 原生 `/api/v1/chat` 时的请求格式——使用 `input` / `system_prompt` / `max_output_tokens`，并解析 `output[]` 响应；OpenAI 兼容端点仍使用 `messages`。

## 这是什么

- 在官方 zh_CN（Beta）基础上补全全部 **1443 个 i18n 英文键**（原有 94 条缺失），并按统一术语表修正错译。
- 对未接入 i18n 的**硬编码界面文案**做静态汉化：侧边栏、对话、资源库、模型搜索、设置、模型服务器、开发者页导航、模型加载器、下载面板等。
- 新增**动态内容翻译层**：开发者文档正文、模型简介/README、扩展包说明、工具说明可按需调用本机 LM Studio 模型翻译；缓存、可关闭、不翻译聊天/模型输出/代码。
- 提供可逆安装/卸载、版本与哈希锁定、语法校验、静态校验与运行时截图。
- **只改界面文案与内容显示**，不触碰模型、运行时、账号、对话数据与业务逻辑。

## 已验证

- 环境：Windows 11 24H2，LM Studio `0.4.30+2`，安装目录 `E:\Program Index\LM Studio`。
- 静态：1443/1443 键有中文；0 缺失；0 空值；0 占位符/标签不匹配；6 个目标 JS 文件语法解析通过。
- 硬编码：673 条属性级替换 + 234 条精确片段替换；主窗口 736 处、下载窗口 10 处、GPU 窗口 15 处、设置分包 `4092.js` 285 处字面量替换；0 条计数不符。
- 运行时：以 `--remote-debugging-port=9223` 启动，CDP 扫描模型服务器页、设置 11 页签、文档/模型/扩展页并截图；应用正常启动，无补丁导致的 JS 报错。
- 动态翻译：IPC 桥接可用；真实 `llama-3.2-3b-instruct` 走原生 `/api/v1/chat`，24 段入队、22 段替换，关闭后恢复 0 段；无 LLM 时显示明确提示。
- 回滚：卸载后 6 个 renderer 文件 + `index.html` + 2 个 main 进程文件 SHA-256 与原始逐字节一致；动态新增文件被删除。
- 版本门禁：把版本改为 `0.4.30+3` 后安装器拒绝写入（exit 1）。

**未验证**：真实 LLM 的译文质量（取决于所加载模型）；其他 LM Studio 版本、其他 Windows 版本、代码签名/分发合规性；本包不是 LM Studio 官方产物。

## 效果对比

### 开发者文档：翻译前 / 翻译后

| 翻译前 | 翻译后 |
|---|---|
| ![开发者文档翻译前](docs/screenshots/docs-before.png) | ![开发者文档翻译后](docs/screenshots/docs-after.png) |

### 模型搜索：翻译前 / 翻译后

| 翻译前 | 翻译后 |
|---|---|
| ![模型搜索翻译前](docs/screenshots/model-search-before.png) | ![模型搜索翻译后](docs/screenshots/model-search-after.png) |

### 对话页

![对话页中文效果](docs/screenshots/chat-zh.png)

### 模型服务器页

![模型服务器页中文效果](docs/screenshots/model-server-labels-zh.png)

### 设置页

![设置页中文效果](docs/screenshots/settings-general-zh.png)

> 截图中的动态翻译后端为 OpenAI 兼容端点（`deepseek-flash`），仅用于演示；默认后端是本机 LM Studio，加载任意对话模型即可，无需外部 API。

## 安装

1. **完全退出 LM Studio**（包括托盘图标；任务管理器里不应有 `LM Studio.exe`）。
2. 双击 `安装汉化.bat`。
   - 若安装在 `C:\Program Files` 等受保护目录，右键“以管理员身份运行”。
3. 安装器会：校验版本/原始哈希 → 备份 → 打补丁 → 清 Code Cache → 校验。
4. 启动 LM Studio；语言保持“简体中文”（设置 → 通用 → 应用语言）。
5. 如果界面仍有旧缓存，完全退出后再启动一次。

命令行等价：

```powershell
node tools/apply.mjs --app "E:\Program Index\LM Studio" --pack "E:\Program Index\LMStudio-zh-CN-0.4.30" --clear-cache
node tools/verify.mjs --app "E:\Program Index\LM Studio" --pack "E:\Program Index\LMStudio-zh-CN-0.4.30"
```

## 卸载

双击 `卸载汉化.bat`，或：

```powershell
node tools/restore.mjs --app "E:\Program Index\LM Studio" --pack "E:\Program Index\LMStudio-zh-CN-0.4.30" --clear-cache
```

卸载使用安装时写入的 `.lmstudio-zh.bak`；校验通过后逐字节恢复。若 LM Studio 已更新、当前文件哈希与补丁记录不符，卸载器默认拒绝，需 `--force`。

## 动态内容翻译

静态补丁无法覆盖会随版本/网络变化的开发者文档正文、模型简介、扩展包与工具说明，所以额外提供运行时翻译层。

1. 在“模型服务器”中加载一个**对话模型**（LLM），启动本地服务器（默认 `http://127.0.0.1:1234`）。
2. 打开 LM Studio，右下角会出现“译”按钮；默认后端是“本机 LM Studio”，模型留空会自动选择已加载的 LLM。
3. 打开开发者文档、模型详情或硬件/扩展页，脚本会把可视区域内的英文段落逐段翻译成中文。
4. 点“译”可打开面板：启用/关闭、后端、端点、模型、API Key、翻译当前页、清除本页、测试连接、清除缓存。
5. 关闭开关会立即恢复英文原文；配置与译文缓存保存在 `localStorage`，不写入 LM Studio 设置。

**不会翻译**：聊天消息、模型输出、用户输入、代码块、日志、端点路径、模型名、URL、文件路径。
**外部后端**：只有手动选择“OpenAI 兼容”并填写端点/Key 后才会把内容发到外部；默认只用本机 LM Studio。
**无 LLM 时**：面板会提示“没有已加载的 LLM 模型”，内容保持英文，不阻塞应用。

翻译桥接通过 preload + main 进程的 `zh-translate:request` IPC 完成，避免 `file://` 到 `localhost` 的 CORS 限制；请求限制 30 秒、512 KB，外部端点需显式开启。

## LM Studio 更新后

自动更新会覆盖 `resources\app\.webpack\renderer\*.js`，补丁随之失效。更新后：

1. 重新运行 `安装汉化.bat`（同版本可直接复用）。
2. 若版本号变了，安装器会拒绝；先运行 `tools/extract.mjs` 重新提取语料，用 `tools/merge.mjs` 按英文原文迁移旧译文，再生成新包。

## 汉化范围与排除项

**已汉化**：侧边栏、对话列表/空状态、资源库、模型搜索筛选与详情 chrome、设置全部导航与通用/外观/模型默认值/集成等页面、开发者页顶部与服务器控制、模型加载器、下载面板、通用按钮/菜单/提示。

**按设计排除**（不是漏翻）：

- 开发者文档正文与 API Reference 默认保留英文；可通过“动态内容翻译”按需翻译（不写入静态包，避免随官方文档更新失效）。
- 模型目录里的模型名、简介、README、下载量、更新时间等在线数据——模型名与下载量保留，简介/README 可由动态翻译层处理。
- 模型输出、聊天内容、用户输入、代码块、文件路径、日志正文。
- 品牌与技术缩写：LM Studio、LM Link、Hub、MCP、RAG、LoRA、GGUF、MLX、API、SDK、CLI、GPU、CPU、VRAM、JSON、Token。
- 版本号、构建号、端点路径、`mcp.json` 等标识符。

## 目录结构

```
LMStudio-zh-CN-0.4.30/
├─ 安装汉化.bat / 卸载汉化.bat / 校验汉化.bat
├─ install.ps1 / uninstall.ps1
├─ README.md / 术语表.md / 汉化报告.md / P0-EXEC.yml
├─ manifest.json / SHA256SUMS.txt / LICENSE-THIRD-PARTY.md
├─ locales/zh_CN/*.json        # 10 个命名空间，1456 个叶子键
├─ hardcoded/ui.json           # 673 条属性替换 + 207 条精确片段
├─ runtime/                    # dynamic-i18n.js/.css + preload/main IPC 桥
├─ tools/                      # apply/restore/verify/corpus/merge/build-ui/runtime-scan
├─ backup/                     # 仅开发机测试用；发布包不包含（版权原因）
└─ verify/                     # 静态报告、模型服务器/设置/动态翻译截图
```

## 故障排查

**提示 LM Studio 正在运行**：完全退出（含托盘）后重试。

**提示版本不匹配**：本包只针对 `0.4.30+2`；不要强行套用，先重新提取/迁移。

**安装成功但界面仍是英文**：确认语言为“简体中文”；删除 `%APPDATA%\LM Studio\Code Cache\js` 后完全重启。

**想手动回滚**：优先双击 `卸载汉化.bat`；它使用安装时生成的 `.lmstudio-zh.bak` 逐字节恢复。发布包不含 LM Studio 原始 renderer 文件（版权原因），不要从 `backup/` 找。

## 已知 P2

- 开发者文档正文需加载 LLM 后由动态翻译层处理；未加载 LLM 时保持英文（导航已静态中文）。
- 模型目录的模型简介/README 需动态翻译；模型名、下载量保留原文。
- 硬件/账户页的运行时扩展包名称与说明来自后端清单，动态层可选择翻译，但扩展名/版本号保留。
- 少量技术标识符（`LLMs`、`GGUF`、`README`、`Alt`、端点路径、版本号）保留原文。
- 官方语言列表仍显示“简体中文 (Beta)”，本包未改官方 Beta 标记。
- 动态翻译质量取决于所选本地模型；术语表与占位符校验只保证不破坏代码/链接，不保证文风统一。

## 来源与许可

- 官方翻译参考：[lmstudio-ai/localization](https://github.com/lmstudio-ai/localization)（zh-CN，与内置 0.4.30 资源一致）。
- 硬编码候选参考：[HeLeiawa/lmstudio_chinese](https://github.com/HeLeiawa/lmstudio_chinese)（MIT），仅作候选底稿，全部经术语表审校；出处与 MIT 许可见 `LICENSE-THIRD-PARTY.md`。
- 本包不包含 LM Studio 二进制；只包含补丁脚本、翻译数据与验证产物。LM Studio 为其权利人商标。