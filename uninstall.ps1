param(
  [string]$AppPath = "",
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$Pack = $PSScriptRoot
$Host.UI.RawUI.WindowTitle = "LM Studio 简体中文汉化包 - 卸载"

function Fail([string]$Text) { Write-Host "[X] $Text" -ForegroundColor Red; exit 1 }

$proc = Get-Process -Name "LM Studio" -ErrorAction SilentlyContinue
if ($proc) { Fail "请完全退出 LM Studio（包括托盘图标）后再卸载。" }

$app = $AppPath
if (-not $app) {
  foreach ($c in @((Join-Path $env:LOCALAPPDATA "Programs\LM Studio"), (Join-Path $env:ProgramFiles "LM Studio"), "E:\Program Index\LM Studio")) {
    if (Test-Path (Join-Path $c "resources\app\package.json")) { $app = (Resolve-Path $c).Path; break }
  }
}
if (-not $app -or -not (Test-Path (Join-Path $app "resources\app\package.json"))) { Fail "未找到 LM Studio，请用 -AppPath 指定。" }

$node = Join-Path $app "resources\app\.webpack\bin\node.exe"
if (-not (Test-Path $node)) { $node = "node" }

$restoreArgs = @((Join-Path $Pack "tools\restore.mjs"), "--app", $app, "--pack", $Pack, "--clear-cache")
if ($Force) { $restoreArgs += "--force" }
& $node @restoreArgs
if ($LASTEXITCODE -ne 0) { Fail "恢复失败；请检查 .lmstudio-zh.bak 是否存在。" }

Write-Host "[OK] 已恢复原始文件。请重新启动 LM Studio。" -ForegroundColor Green
Read-Host "按回车退出"