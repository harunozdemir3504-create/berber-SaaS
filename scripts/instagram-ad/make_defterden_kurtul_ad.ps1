# scripts/instagram-ad/make_defterden_kurtul_ad.ps1
# VIP Randevu - Instagram Reels reklam videosu: Defterden Kurtul / Tek Çözüm (1080x1920, 30fps, 19 sn, kalın erkek sesli + müzikli)
# Kullanım: powershell -ExecutionPolicy Bypass -File scripts\instagram-ad\make_defterden_kurtul_ad.ps1 [-Preview]
param([switch]$Preview, [string]$Times = "0.9,2.8,4.9,6.9,9.8,13.5,17.5")

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$root = Split-Path -Parent (Split-Path -Parent $here)

$ffmpeg = "C:\Program Files\Softdeluxe\Free Download Manager\ffmpeg.exe"
if (-not (Test-Path $ffmpeg)) { $ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe" }

$cs = Get-Content -Raw -Encoding UTF8 (Join-Path $here "DefterdenKurtulAd.cs")
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

$tmp = Join-Path $root "tmp_defterden_kurtul_ad"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

if ($Preview) {
    [DefterdenKurtulAd]::Preview($tmp, $Times)
    Write-Host "Onizleme kareleri: $tmp"
    exit 0
}

$outDir = Join-Path $root "reels-videolari"
$pubOutDir = Join-Path $root "public\reels-videolari"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
New-Item -ItemType Directory -Force -Path $pubOutDir | Out-Null

$musicWav = Join-Path $tmp "muzik.wav"
$finalWav = Join-Path $tmp "final_audio.wav"
$out = Join-Path $outDir "instagram-reklam-defterden-kurtul.mp4"
$pubOut = Join-Path $pubOutDir "instagram-reklam-defterden-kurtul.mp4"

Write-Host ">>> Muzik sentezleniyor..."
[DefterdenKurtulAd]::MakeAudio($musicWav)

$hasVo = $true
for ($i = 0; $i -lt 7; $i++) {
    if (-not (Test-Path (Join-Path $tmp "vo_$i.mp3"))) { $hasVo = $false }
}

if ($hasVo) {
    Write-Host ">>> Kalin erkek seslendirmesi ve muzik miksleniyor..."
    # Her sahneye milisaniye bazli senkron + sicak kalin erkek sesi EQ/kompresor + muzigi yumusak alt plana alma
    $fc = @(
        "[0:a]volume=0.26[bg];",
        "[1:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.18,adelay=50|50[v0];",
        "[2:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.20,adelay=1850|1850[v1];",
        "[3:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.20,adelay=4000|4000[v2];",
        "[4:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.18,adelay=6050|6050[v3];",
        "[5:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.12,adelay=8250|8250[v4];",
        "[6:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.16,adelay=11550|11550[v5];",
        "[7:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB,atempo=1.10,adelay=15650|15650[v6];",
        "[v0][v1][v2][v3][v4][v5][v6]amix=inputs=7:duration=longest,volume=7.2,highpass=f=65,equalizer=f=110:t=q:w=1.2:g=4.5,equalizer=f=3000:t=q:w=1.5:g=2.0,acompressor=threshold=-16dB:ratio=3:attack=8:release=120:makeup=2dB,volume=1.35[vo];",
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
        -i (Join-Path $tmp "vo_6.mp3") `
        -filter_complex $fc -map "[outa]" -ar 44100 -ac 2 -t 19 $finalWav
    if ($LASTEXITCODE -ne 0) { throw "Ses miksleme hatasi: $LASTEXITCODE" }
    $audioForRender = $finalWav
} else {
    $audioForRender = $musicWav
}

Write-Host ">>> Video render ediliyor..."
$sw = [Diagnostics.Stopwatch]::StartNew()
[DefterdenKurtulAd]::Render($ffmpeg, $audioForRender, $out)
Copy-Item $out $pubOut -Force
Write-Host (">>> TAMAM ({0:N0} sn): {1} ve {2}" -f $sw.Elapsed.TotalSeconds, $out, $pubOut)
