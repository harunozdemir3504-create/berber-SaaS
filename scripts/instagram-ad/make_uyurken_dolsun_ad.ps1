# scripts/instagram-ad/make_uyurken_dolsun_ad.ps1
# VIP Randevu - Instagram Reels reklam videosu: Sen Uyurken Bile Koltugun Dolsun (1080x1920, 30fps, 22 sn, kalin erkek sesli + muzikli)
# Kullanim: powershell -ExecutionPolicy Bypass -File scripts\instagram-ad\make_uyurken_dolsun_ad.ps1 [-Preview]
param([switch]$Preview, [string]$Times = "1.8,5.8,8.5,11.4,15.5,20.0")

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$root = Split-Path -Parent (Split-Path -Parent $here)

$ffmpeg = "C:\Program Files\Softdeluxe\Free Download Manager\ffmpeg.exe"
if (-not (Test-Path $ffmpeg)) { $ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe" }

$cs = Get-Content -Raw -Encoding UTF8 (Join-Path $here "UyurkenDolsunAd.cs")
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$tmp = Join-Path $root "tmp_uyurken_dolsun_ad"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

if ($Preview) {
    [UyurkenDolsunAd]::Preview($tmp, $Times)
    Write-Host "Onizleme kareleri: $tmp"
    exit 0
}

$outDir = Join-Path $root "reels-videolari"
$pubOutDir = Join-Path $root "public\reels-videolari"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
New-Item -ItemType Directory -Force -Path $pubOutDir | Out-Null

$musicWav = Join-Path $tmp "muzik.wav"
$finalWav = Join-Path $tmp "final_audio.wav"
$out = Join-Path $outDir "instagram-reklam-uyurken-dolsun.mp4"
$pubOut = Join-Path $pubOutDir "instagram-reklam-uyurken-dolsun.mp4"

Write-Host ">>> Muzik sentezleniyor..."
[UyurkenDolsunAd]::MakeAudio($musicWav)

$hasVo = $true
for ($i = 0; $i -lt 6; $i++) {
    if (-not (Test-Path (Join-Path $tmp "vo_$i.mp3"))) { $hasVo = $false }
}

if ($hasVo) {
    Write-Host ">>> Kalin erkek seslendirmesi ve muzik miksleniyor..."
    $fc = @(
        "[0:a]volume=0.25[bg];",
        "[1:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.12,adelay=100|100[v0];",
        "[2:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.12,adelay=3300|3300[v1];",
        "[3:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.05,adelay=8000|8000[v2];",
        "[4:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.08,adelay=9900|9900[v3];",
        "[5:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.13,adelay=12700|12700[v4];",
        "[6:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.06,adelay=17750|17750[v5];",
        "[v0][v1][v2][v3][v4][v5]amix=inputs=6:duration=longest,volume=6.4,highpass=f=65,equalizer=f=110:t=q:w=1.2:g=4.8,equalizer=f=3000:t=q:w=1.5:g=2.0,acompressor=threshold=-16dB:ratio=3:attack=8:release=120:makeup=2dB,volume=1.35[vo];",
        "[bg][vo]amix=inputs=2:duration=first,volume=1.9,alimiter=limit=0.95[outa]"
    ) -join ""

    & $ffmpeg -y -loglevel error `
        -i $musicWav `
        -i (Join-Path $tmp "vo_0.mp3") `
        -i (Join-Path $tmp "vo_1.mp3") `
        -i (Join-Path $tmp "vo_2.mp3") `
        -i (Join-Path $tmp "vo_3.mp3") `
        -i (Join-Path $tmp "vo_4.mp3") `
        -i (Join-Path $tmp "vo_5.mp3") `
        -filter_complex $fc -map "[outa]" -ar 44100 -ac 2 -t 22 $finalWav
    if ($LASTEXITCODE -ne 0) { throw "Ses miksleme hatasi: $LASTEXITCODE" }
    $audioForRender = $finalWav
} else {
    $audioForRender = $musicWav
}

Write-Host ">>> Video render ediliyor..."
$sw = [Diagnostics.Stopwatch]::StartNew()
[UyurkenDolsunAd]::Render($ffmpeg, $audioForRender, $out)
Copy-Item $out $pubOut -Force
Write-Host (">>> TAMAM ({0:N0} sn): {1} ve {2}" -f $sw.Elapsed.TotalSeconds, $out, $pubOut)
