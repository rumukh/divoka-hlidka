<#
Renders the takes listed in tracks.json with the local ACE-Step 1.5 XL-SFT model (50 steps,
instrumental) and copies the lossless files to .captures\audio\music\takes. Takes that already exist
are skipped, so the script can be stopped and started again.

    pwsh tools\audio\music\generate.ps1 [-Only cave,boss]
#>
[CmdletBinding()]
param([string[]]$Only)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Only = @($Only | ForEach-Object { $_ -split "," } | Where-Object { $_ })
$helper = "$HOME\.copilot\skills\ace-step-music\scripts\generate-music.ps1"
$aceOutputs = "C:\AI\ACE-Step-1.5\outputs"
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$takes = Join-Path $root ".captures\audio\music\takes"
New-Item -ItemType Directory -Force $takes | Out-Null
$config = Get-Content -Raw -Encoding utf8 (Join-Path $PSScriptRoot "tracks.json") | ConvertFrom-Json

function Get-Service7865 {
    $listener = Get-NetTCPConnection -State Listen -LocalPort 7865 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" }
}

function Stop-OwnService {
    $service = Get-Service7865
    if ($service -and $service.CommandLine -like "*ACE-Step-1.5*") {
        Stop-Process -Id $service.ProcessId -Force
        Start-Sleep -Seconds 6
    }
}

# A service that was already running belongs to someone else: use it, but never restart it.
$own = -not (Get-Service7865)

# Two things keep a shared machine usable. The PyTorch planner leaves VRAM while the diffusion runs
# (vLLM keeps 5 GB, and the GPU starts swapping as soon as Blender is open too), and because the
# service grows by about 6 GB of RAM with every take, it gets a fresh start when it is too big.
$env:ACESTEP_LM_BACKEND = "pt"
$tooBig = 36GB

# First take of every track, then the second ones: a usable set exists as early as possible.
$rounds = ($config.tracks | ForEach-Object { $_.takes.Count } | Measure-Object -Maximum).Maximum
try {
    for ($round = 0; $round -lt $rounds; $round++) {
        foreach ($track in $config.tracks) {
            if ($Only.Count -and $Only -notcontains $track.id) { continue }
            if ($round -ge $track.takes.Count) { continue }
            $seed = $track.takes[$round]
            $name = "dh-$($track.id)-$seed"
            $target = Join-Path $takes "$name.flac"
            if (Test-Path -LiteralPath $target) { continue }
            $source = Join-Path $aceOutputs "$name.flac"
            if (-not (Test-Path -LiteralPath $source)) {
                $service = Get-Service7865
                if ($own -and $service -and (Get-Process -Id $service.ProcessId).PrivateMemorySize64 -gt $tooBig) { Stop-OwnService }
                $captionFile = Join-Path $takes "$name.caption.txt"
                [IO.File]::WriteAllText($captionFile, $track.caption, [Text.UTF8Encoding]::new($false))
                $watch = [Diagnostics.Stopwatch]::StartNew()
                & $helper -PromptFile $captionFile -Instrumental -OutputName $name `
                    -DurationSeconds $track.seconds -Bpm $track.bpm -KeyScale $track.key `
                    -TimeSignature $track.time -Seed $seed -Steps 50 | Out-String | Write-Verbose
                "{0} rendered in {1:n0} s" -f $name, $watch.Elapsed.TotalSeconds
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
