param(
 [Parameter(Mandatory=$true)][string]$Exe,
 [Parameter(Mandatory=$true)][string]$GameDir,
 [Parameter(Mandatory=$true)][string]$Case,
 [string]$CasesDir = (Join-Path $PSScriptRoot "..\cases"),
 [string]$OutDir = (Join-Path $PSScriptRoot "..\native-results")
)
$ErrorActionPreference = "Stop"
if ($Case -notmatch '^(t4[34]-s(17|101|2026)-(legacy|above)|fm43-s(17|101|2026|65537)-(legacy|above)-(stable|current))$') { throw "Unknown fixed-input case" }
$exePath = (Resolve-Path -LiteralPath $Exe).Path
$gamePath = (Resolve-Path -LiteralPath $GameDir).Path
$inputPath = (Resolve-Path -LiteralPath (Join-Path $CasesDir "$Case.txt")).Path
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$outputPath = Join-Path (Resolve-Path -LiteralPath $OutDir).Path "$Case.native.jsonl"
if ((Test-Path -LiteralPath $outputPath) -or (Test-Path -LiteralPath "$outputPath.status.txt")) { throw "Choose a fresh output directory; no overwrite." }
foreach($path in @($inputPath,$outputPath)){if($path -match '[^\x00-\x7F]'){throw "Use ASCII trace input/output paths for the native narrow-path file streams."}}
$oldInput = $env:WINFISH_TRACE_INPUT
$oldOutput = $env:WINFISH_TRACE_OUT
try {
 $env:WINFISH_TRACE_INPUT = $inputPath
 $env:WINFISH_TRACE_OUT = $outputPath
 $proc = Start-Process -FilePath $exePath -WorkingDirectory $gamePath -PassThru
 Write-Host "PID $($proc.Id); trace output: $outputPath"
 Write-Host "Start a fresh matching normal Adventure level with the exact pets. Once armed, do not click or hold a mouse button. Wait for the end row or inspect the .status.txt."
} finally {
 $env:WINFISH_TRACE_INPUT = $oldInput
 $env:WINFISH_TRACE_OUT = $oldOutput
}
