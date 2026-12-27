<#
Renders the takes listed in tracks.json with the local ACE-Step 1.5 XL-SFT model (50 steps,
instrumental) and copies the lossless files to .captures\audio\music\takes. Takes that already exist
are skipped, so the script can be stopped and started again. It waits while others need the graphics
card or the memory.

    pwsh tools\audio\music\generate.ps1 [-Only cave,boss] [-Rounds 1] [-Mine]
#>
[CmdletBinding()]
param(
    [string[]]$Only,
    # How many takes of each track; 0 = all that are listed.
    [int]$Rounds = 0,
    # What must be free before a take starts, in MB of video memory and GB of memory.
    [int]$FreeVideo = 9000,
    [int]$FreeMemory = 10,
    # A service that already runs was started by this script before and may be stopped by it.
    [switch]$Mine
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Only = @($Only | ForEach-Object { $_ -split "," } | Where-Object { $_ })
$helper = "$HOME\.copilot\skills\ace-step-music\scripts\generate-music.ps1"
$aceOutputs = "C:\AI\ACE-Step-1.5\outputs"
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$takes = Join-Path $root ".captures\audio\music\takes"
New-Item -ItemType Directory -Force $takes | Out-Null
function Read-Tracks { Get-Content -Raw -Encoding utf8 (Join-Path $PSScriptRoot "tracks.json") | ConvertFrom-Json }
$config = Read-Tracks

function Get-Service7865 {
    $listener = Get-NetTCPConnection -State Listen -LocalPort 7865 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" }
}

function Test-Loading {
    [bool](Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object CommandLine -like "*acestep.exe*--port 7865*")
}

function Stop-OwnService {
    $service = Get-Service7865
    if ($service -and $service.CommandLine -like "*ACE-Step-1.5*") {
        Stop-Process -Id $service.ProcessId -Force
        Start-Sleep -Seconds 6
    }
}

# A service that was already running belongs to someone else: use it, but never restart it.
$own = $Mine -or -not (Get-Service7865)

# Two things keep a shared machine usable. The PyTorch planner leaves VRAM while the diffusion runs
# (vLLM keeps 5 GB, and the GPU starts swapping as soon as Blender is open too), and because the
# service grows by about 6 GB of RAM with every take, it gets a fresh start when memory runs short.
# Loading takes minutes, so not earlier.
$env:ACESTEP_LM_BACKEND = "pt"

function Get-FreeMemory { (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB }

function Wait-ForRoom {
    $since = $null
    while ($true) {
        $video = [int](& nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits | Select-Object -First 1)
        $memory = Get-FreeMemory
        if ($video -ge $FreeVideo -and $memory -ge $FreeMemory) { return }
        if (-not $since) {
            $since = Get-Date
            Write-Host ("{0:HH:mm} waiting: {1} MB of video memory and {2:n0} GB of memory are free" -f $since, $video, $memory)
        }
        Start-Sleep -Seconds 20
    }
}

# First take of every track, then the second ones: a usable set exists as early as possible.
$most = ($config.tracks | ForEach-Object { $_.takes.Count } | Measure-Object -Maximum).Maximum
if ($Rounds -gt 0) { $most = [math]::Min($most, $Rounds) }
try {
    for ($round = 0; $round -lt $most; $round++) {
        foreach ($id in $config.tracks.id) {
            if ($Only.Count -and $Only -notcontains $id) { continue }
            # A caption may have become better while the last take was rendered.
            $track = (Read-Tracks).tracks | Where-Object id -eq $id
            if ($round -ge $track.takes.Count) { continue }
            $seed = $track.takes[$round]
            $name = "dh-$($track.id)-$seed"
            $target = Join-Path $takes "$name.flac"
            if (Test-Path -LiteralPath $target) { continue }
            $source = Join-Path $aceOutputs "$name.flac"
            if (-not (Test-Path -LiteralPath $source)) {
                if ($own -and (Get-FreeMemory) -lt $FreeMemory + 4) { Stop-OwnService }
                Wait-ForRoom
                $captionFile = Join-Path $takes "$name.caption.txt"
                [IO.File]::WriteAllText($captionFile, $track.caption, [Text.UTF8Encoding]::new($false))
                $watch = [Diagnostics.Stopwatch]::StartNew()
                # On a busy machine the service answers late: that is no reason to give up a night's work.
                for ($try = 1; ; $try++) {
                    try {
                        & $helper -PromptFile $captionFile -Instrumental -OutputName $name `
                            -DurationSeconds $track.seconds -Bpm $track.bpm -KeyScale $track.key `
                            -TimeSignature $track.time -Seed $seed -Steps 50 | Out-String | Write-Verbose
                        break
                    }
                    catch {
                        if ($try -ge 4) { throw }
                        "{0:HH:mm} {1}, try {2}: {3}" -f (Get-Date), $name, $try, $_.Exception.Message
                        Start-Sleep -Seconds 60
                        # A service that is only slow in loading must not get a second one beside it.
                        for ($wait = 0; $wait -lt 60 -and -not (Get-Service7865) -and (Test-Loading); $wait++) { Start-Sleep -Seconds 15 }
                    }
                }
                "{0:HH:mm} {1} rendered in {2:n0} s" -f (Get-Date), $name, $watch.Elapsed.TotalSeconds
                Remove-Item -LiteralPath $captionFile
            }
            Copy-Item -LiteralPath $source -Destination $target
            Copy-Item -LiteralPath (Join-Path $aceOutputs "$name.json") -Destination (Join-Path $takes "$name.json")
        }
    }
}
finally {
    if ($own) { Stop-OwnService }
}
"done"
