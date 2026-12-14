# Pofuduk: one-line install on Windows 10/11 (Windows PowerShell 5.1 or PowerShell 7)
#
#   irm https://raw.githubusercontent.com/ipeq32/pofuduk/main/kur.ps1 | iex
#
# Reads latest.yml of the newest release, downloads the installer for this PC (x64 or ARM64),
# checks its size and SHA-512 against latest.yml, installs it for this user without the wizard
# (no admin rights) and starts Pofuduk. Running it again updates or repairs the installation.
# A file PowerShell downloads carries no "downloaded from the internet" mark, so Windows does not
# show the SmartScreen prompt that a browser download of the same, still unsigned, installer gets.
# POFUDUK_INSTALL_FEED points it at another folder with latest.yml and the installers (tests).
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'   # Windows PowerShell downloads crawl with the progress bar on
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $tr = (Get-UICulture).TwoLetterISOLanguageName -eq 'tr' -or (Get-Culture).TwoLetterISOLanguageName -eq 'tr'
    function Say([string]$turkish, [string]$english) { if ($tr) { Write-Host $turkish } else { Write-Host $english } }

    $releases = 'https://github.com/ipeq32/pofuduk/releases'
    $feed = if ($env:POFUDUK_INSTALL_FEED) { $env:POFUDUK_INSTALL_FEED.TrimEnd('/') } else { "$releases/latest/download" }
    $work = Join-Path ([IO.Path]::GetTempPath()) ('pofuduk-kur-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $work | Out-Null
    try {
        # the native architecture, also from an x64 PowerShell running emulated on ARM64
        $arch = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment' -ErrorAction SilentlyContinue).PROCESSOR_ARCHITECTURE
        if (-not $arch) { $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE } }
        $arm = $arch -eq 'ARM64'

        $yml = Join-Path $work 'latest.yml'
        Invoke-WebRequest -UseBasicParsing -Uri "$feed/latest.yml" -OutFile $yml
        $text = [IO.File]::ReadAllText($yml)
        $version = [regex]::Match($text, '(?m)^version:\s*(\S+)').Groups[1].Value
        $entries = foreach ($m in [regex]::Matches($text, '(?m)^\s*-\s*url:\s*(\S+)\s*\r?\n\s*sha512:\s*(\S+)\s*\r?\n\s*size:\s*(\d+)')) {
            [pscustomobject]@{ Name = $m.Groups[1].Value; Sha512 = $m.Groups[2].Value; Size = [long]$m.Groups[3].Value }
        }
        $pick = $null
        if ($arm) { $pick = $entries | Where-Object { $_.Name -like '*-win-arm64.exe' } | Select-Object -First 1 }
        if (-not $pick) { $pick = $entries | Where-Object { $_.Name -like '*-win-x64.exe' } | Select-Object -First 1 }
        if (-not $version -or -not $pick) { throw $(if ($tr) { 'latest.yml içinde Windows kurulum dosyası yok' } else { 'latest.yml lists no Windows installer' }) }

        # the release named in latest.yml, so a release published meanwhile cannot swap the file
        $base = if ($env:POFUDUK_INSTALL_FEED) { $feed } else { "$releases/download/v$version" }
        Say "Pofuduk $version indiriliyor ($($pick.Name), $([math]::Round($pick.Size / 1MB)) MB)..." "Downloading Pofuduk $version ($($pick.Name), $([math]::Round($pick.Size / 1MB)) MB)..."
        $setup = Join-Path $work $pick.Name
        Invoke-WebRequest -UseBasicParsing -Uri "$base/$($pick.Name)" -OutFile $setup
        $stream = [IO.File]::OpenRead($setup)
        try { $digest = [Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($stream)) } finally { $stream.Dispose() }
        if ((Get-Item -LiteralPath $setup).Length -ne $pick.Size -or $digest -ne $pick.Sha512) {
            throw $(if ($tr) { 'indirilen dosya latest.yml ile tutmuyor (boyut ya da SHA-512)' } else { 'the download does not match latest.yml (size or SHA-512)' })
        }

        Say 'Kuruluyor...' 'Installing...'
        $proc = Start-Process -FilePath $setup -ArgumentList '/S', '/currentuser' -PassThru
        $null = $proc.Handle   # Windows PowerShell only keeps the exit code with a handle open
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) { throw $(if ($tr) { "kurulum programı $($proc.ExitCode) koduyla bitti" } else { "the installer exited with code $($proc.ExitCode)" }) }

        # electron-builder's uninstall entry has no InstallLocation: the uninstaller sits next to the app
        $entry = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
            Where-Object { $_.DisplayName -like 'Pofuduk*' -and $_.UninstallString } | Select-Object -First 1
        $uninstaller = if ($entry) { [regex]::Match($entry.UninstallString, '^"?([^"]+?\.exe)').Groups[1].Value }
        $dir = if ($uninstaller) { Split-Path -Parent $uninstaller } else { Join-Path $env:LOCALAPPDATA 'Programs\Pofuduk' }
        $app = Join-Path $dir 'Pofuduk.exe'
        if (-not (Test-Path -LiteralPath $app)) { throw $(if ($tr) { "kurulumdan sonra $app bulunamadı" } else { "$app is missing after the install" }) }
        Start-Process -FilePath $app
        Say "Pofuduk $version kuruldu ve açılıyor. Başlat menüsünde ve masaüstünde kısayolu var." "Pofuduk $version is installed and starting. It has shortcuts in the Start menu and on the desktop."
    } catch {
        throw $(if ($tr) { "Pofuduk kurulamadı: $($_.Exception.Message)" } else { "Pofuduk could not be installed: $($_.Exception.Message)" })
    } finally {
        Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    }
}
