# scripts/instagram-ad/make_instagram_ad.ps1
# VIP Randevu - Instagram Reels reklam videosu (1080x1920, 30fps, 22 sn, müzikli)
# Kullanım:  powershell -ExecutionPolicy Bypass -File scripts\instagram-ad\make_instagram_ad.ps1 [-Preview]
param([switch]$Preview, [string]$Times = "1.2,4.9,6.6,8.2,10.9,14.2,16.9,19.8")

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$root = Split-Path -Parent (Split-Path -Parent $here)

$ffmpeg = "C:\Program Files\Softdeluxe\Free Download Manager\ffmpeg.exe"
if (-not (Test-Path $ffmpeg)) { $ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe" }

$cs = Get-Content -Raw -Encoding UTF8 (Join-Path $here "InstagramAd.cs")
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$tmp = Join-Path $root "tmp_instagram_ad"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

if ($Preview) {
    [InstagramAd]::Preview($tmp, $Times)
    Write-Host "Onizleme kareleri: $tmp"
    exit 0
}

$outDir = Join-Path $root "reels-videolari"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$wav = Join-Path $tmp "muzik.wav"
$out = Join-Path $outDir "instagram-reklam-vip-randevu.mp4"

Write-Host ">>> Muzik sentezleniyor..."
[InstagramAd]::MakeAudio($wav)
Write-Host ">>> Video render ediliyor..."
$sw = [Diagnostics.Stopwatch]::StartNew()
[InstagramAd]::Render($ffmpeg, $wav, $out)
Write-Host (">>> TAMAM ({0:N0} sn): {1}" -f $sw.Elapsed.TotalSeconds, $out)
