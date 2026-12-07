@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "& { $app=''; foreach($c in @((Join-Path $env:LOCALAPPDATA 'Programs\LM Studio'),(Join-Path $env:ProgramFiles 'LM Studio'),'E:\Program Index\LM Studio')){ if(Test-Path (Join-Path $c 'resources\app\package.json')){ $app=$c; break } }; if(-not $app){ Write-Host '未找到 LM Studio'; exit 1 }; $node=Join-Path $app 'resources\app\.webpack\bin\node.exe'; if(-not (Test-Path $node)){ $node='node' }; & $node (Join-Path $PWD 'tools\verify.mjs') --app $app --pack $PWD }"
pause