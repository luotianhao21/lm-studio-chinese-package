param(
  [string]$AppPath = ""
)

$ErrorActionPreference = "Stop"
$Pack = $PSScriptRoot
$Host.UI.RawUI.WindowTitle = "LM Studio 简体中文汉化包"

function Write-Step([string]$Text) { Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "[OK] $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "[!] $Text" -ForegroundColor Yellow }
function Fail([string]$Text) { Write-Host "[X] $Text" -ForegroundColor Red; exit 1 }

function Find-LMStudio {
  $candidates = @()
  if ($AppPath) { $candidates += $AppPath }
  $candidates += @(
    (Join-Path $env:LOCALAPPDATA "Programs\LM Studio"),
    (Join-Path $env:ProgramFiles "LM Studio"),
    (Join-Path ${env:ProgramFiles(x86)} "LM Studio"),
    "E:\Program Index\LM Studio"
  )
  $registryRoots = @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
  )
  foreach ($root in $registryRoots) {
    try {
      Get-ItemProperty $root -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -like "*LM Studio*" -and $_.InstallLocation } |
        ForEach-Object { $candidates += $_.InstallLocation.TrimEnd('\') }
    } catch { }
  }
  foreach ($c in $candidates) {
    if ($c -and (Test-Path (Join-Path $c "resources\app\package.json"))) { return (Resolve-Path $c).Path }
  }
  return $null
}

Write-Step "查找 LM Studio 安装目录"
$app = Find-LMStudio
if (-not $app) {
  Fail "未找到 LM Studio。请把本汉化包放到 LM Studio 安装目录旁，或用 -AppPath 指定路径。"
}
Write-Ok "安装目录：$app"

$pkg = Get-Content -Raw -Encoding UTF8 (Join-Path $app "resources\app\package.json") | ConvertFrom-Json
Write-Host "    版本：$($pkg.version)"
if ($pkg.version -ne "0.4.30+2") {
  Write-Warn "本汉化包针对 0.4.30+2 制作，当前版本为 $($pkg.version)。"
  $answer = Read-Host "继续可能损坏界面。输入 FORCE 继续，其他任意键退出"
  if ($answer -ne "FORCE") { Fail "已取消。" }
}

$proc = Get-Process -Name "LM Studio" -ErrorAction SilentlyContinue
if ($proc) {
  Write-Warn "检测到 LM Studio 正在运行。请完全退出（包括托盘图标）后重试。"
  Read-Host "按回车退出"
  exit 1
}

$node = Join-Path $app "resources\app\.webpack\bin\node.exe"
if (-not (Test-Path $node)) { $node = "node" }
Write-Step "应用汉化补丁"
& $node (Join-Path $Pack "tools\apply.mjs") --app $app --pack $Pack --clear-cache
if ($LASTEXITCODE -ne 0) { Fail "补丁应用失败，未写入或已回滚。" }

Write-Step "校验补丁"
& $node (Join-Path $Pack "tools\verify.mjs") --app $app --pack $Pack
if ($LASTEXITCODE -ne 0) { Write-Warn "校验有告警，请查看 verify\report.json" }

Write-Ok "汉化完成。请启动 LM Studio，语言保持“简体中文”。"
Write-Host "卸载：双击 卸载汉化.bat，或运行 tools\restore.mjs"
Read-Host "按回车退出"