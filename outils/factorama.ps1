# FACTORAMA : installation, démarrage, arrêt et mise à jour du serveur du bureau (Windows).
# Lancé par les fichiers .bat du dossier FACTORAMA : personne n'a besoin d'ouvrir ce fichier.
param(
  [ValidateSet('install', 'start', 'stop', 'update', 'admin')] [string]$Action = 'start',
  [switch]$Quiet
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Data = Join-Path $Root 'data'
$Port = 8080
try { $c = Get-Content (Join-Path $Root 'factorama.config.json') -Raw | ConvertFrom-Json; if ($c.port) { $Port = [int]$c.port } } catch { }
if ($c -and $c.dataDir) { $Data = [IO.Path]::GetFullPath((Join-Path $Root $c.dataDir)) }
$Log = Join-Path $Data 'factorama.log'

function Say([string]$t, [string]$color = 'Gray') { Write-Host "  $t" -ForegroundColor $color }
function Title([string]$t) { Write-Host ''; Write-Host "  $t" -ForegroundColor Red; Write-Host '' }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }

function Node-Version {
  $n = Get-Command node -ErrorAction SilentlyContinue
  if (-not $n) { return $null }
  try { return [version](& node -p "process.versions.node") } catch { return $null }
}
function Node-Ok { $v = Node-Version; return ($v -ne $null) -and ($v -ge [version]'22.13.0') }

function Is-Running {
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:$Port/api/setup"; return $r.StatusCode -eq 200 } catch { return $false }
}

function Office-Urls {
  $name = "http://$($env:COMPUTERNAME.ToLower()):$Port"
  $ips = @()
  try {
    $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
      ForEach-Object { "http://$($_.IPAddress):$Port" }
  } catch { }
  return @{ name = $name; ips = @($ips) }
}

function Start-Server {
  if (Is-Running) { if (-not $Quiet) { Say "FACTORAMA tourne déjà." 'Green' }; return $true }
  if (-not (Node-Ok)) { Refresh-Path }
  if (-not (Node-Ok)) { Say "Node.js n'est pas installé : lancez d'abord INSTALLER-FACTORAMA." 'Yellow'; return $false }
  New-Item -ItemType Directory -Force $Data | Out-Null
  if ((Test-Path $Log) -and ((Get-Item $Log).Length -gt 5MB)) { Move-Item -Force $Log "$Log.ancien" }
  $node = (Get-Command node).Source
  $cmd = "/c `"`"$node`" --no-warnings server\start.js >> `"$Log`" 2>&1`""
  Start-Process -FilePath 'cmd.exe' -ArgumentList $cmd -WorkingDirectory $Root -WindowStyle Hidden
  for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 500; if (Is-Running) { return $true } }
  Say "FACTORAMA n'a pas démarré. Dernières lignes du journal :" 'Yellow'
  if (Test-Path $Log) { Get-Content $Log -Tail 12 | ForEach-Object { Say $_ } }
  return $false
}

function Stop-Server {
  $ids = @()
  try { $ids += Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -ExpandProperty OwningProcess } catch { }
  $pidFile = Join-Path $Data 'factorama.pid'
  if (Test-Path $pidFile) { $ids += [int](Get-Content $pidFile -First 1); Remove-Item -Force $pidFile }
  foreach ($id in ($ids | Sort-Object -Unique)) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -eq 'node') { Stop-Process -Id $id -Force }
  }
  for ($i = 0; $i -lt 20 -and (Is-Running); $i++) { Start-Sleep -Milliseconds 250 }
}

function Make-UrlFile([string]$path, [string]$url) {
  Set-Content -Path $path -Encoding ASCII -Value "[InternetShortcut]`r`nURL=$url`r`n"
}

function Do-Admin {
  # Étape lancée avec les droits administrateur (une seule fois, à l'installation).
  try {
    Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' } | ForEach-Object { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private }
  } catch { }
  & netsh advfirewall firewall delete rule name=FACTORAMA | Out-Null
  & netsh advfirewall firewall add rule name=FACTORAMA dir=in action=allow protocol=TCP localport=$Port profile=private,domain | Out-Null
  & powercfg /change standby-timeout-ac 0
  & powercfg /change hibernate-timeout-ac 0
}

function Do-Install {
  Title 'Installation de FACTORAMA sur ce serveur'

  Say '1/5  Node.js (le moteur de FACTORAMA)...'
  if (-not (Node-Ok)) {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
      Say '     Installation automatique de Node.js LTS, patientez 1 à 2 minutes...'
      & winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements --silent
      Refresh-Path
    }
    if (-not (Node-Ok)) {
      Say "Node.js n'a pas pu s'installer tout seul." 'Yellow'
      Say "La page de téléchargement va s'ouvrir : cliquez sur « Windows Installer (.msi) », installez avec les choix par défaut," 'Yellow'
      Say "puis relancez INSTALLER-FACTORAMA." 'Yellow'
      Start-Process 'https://nodejs.org/fr/download'
      return
    }
  }
  Say "     OK (version $(Node-Version))" 'Green'

  Say '2/5  Vérification de FACTORAMA...'
  & node --no-warnings server\start.js --check
  if ($LASTEXITCODE -ne 0) { Say 'La vérification a échoué (voir ci-dessus).' 'Yellow'; return }

  Say "3/5  Ouverture du réseau du bureau (Windows va demander l'autorisation : répondez Oui)..."
  try {
    Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Action admin"
    Say '     OK : pare-feu ouvert pour le réseau du bureau uniquement, mise en veille désactivée sur secteur.' 'Green'
  } catch {
    Say "     Autorisation refusée : les autres postes risquent de ne pas joindre FACTORAMA." 'Yellow'
    Say "     Au premier démarrage, si Windows le demande, autorisez Node.js sur les « réseaux privés »." 'Yellow'
  }

  Say '4/5  Démarrage automatique et raccourcis...'
  $startup = [Environment]::GetFolderPath('Startup')
  $vbs = "CreateObject(""WScript.Shell"").Run ""powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """"$PSCommandPath"""" -Action start -Quiet"", 0, False"
  Set-Content -Path (Join-Path $startup 'FACTORAMA.vbs') -Value $vbs -Encoding Unicode
  $desktop = [Environment]::GetFolderPath('Desktop')
  Make-UrlFile (Join-Path $desktop 'FACTORAMA.url') "http://localhost:$Port"
  $u = Office-Urls
  Make-UrlFile (Join-Path $Root 'FACTORAMA (pour les postes du bureau).url') $u.name
  $txt = @("FACTORAMA : adresse à ouvrir sur chaque ordinateur du bureau", '', "   $($u.name)", '')
  if ($u.ips.Count) { $txt += 'Si cette adresse ne s''ouvre pas sur un poste, utilisez :'; $txt += ($u.ips | ForEach-Object { "   $_" }); $txt += '' }
  $txt += 'Astuce : ouvrez l''adresse dans Chrome ou Edge, puis Ctrl+D pour l''ajouter aux favoris.'
  Set-Content -Path (Join-Path $Root 'ADRESSE-FACTORAMA.txt') -Value $txt -Encoding UTF8
  Say '     OK : FACTORAMA démarrera tout seul, sans fenêtre, à chaque ouverture de session.' 'Green'

  Say '5/5  Démarrage...'
  if (Start-Server) {
    Title 'C''est prêt !'
    Say "Sur ce serveur :            http://localhost:$Port" 'White'
    Say "Sur les postes du bureau :  $($u.name)" 'White'
    foreach ($ip in $u.ips) { Say "                            $ip  (si le nom ne marche pas)" }
    Write-Host ''
    Say 'Ces adresses sont aussi dans le fichier ADRESSE-FACTORAMA.txt, et dans FACTORAMA > Comptes.'
    Start-Process "http://localhost:$Port"
  }
}

function Do-Update {
  Title 'Mise à jour de FACTORAMA'
  $repo = (Get-Content (Join-Path $PSScriptRoot 'depot.txt') -First 1).Trim()
  $tmp = Join-Path $env:TEMP 'factorama-maj'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  New-Item -ItemType Directory $tmp | Out-Null
  Say "1/4  Téléchargement de la dernière version ($repo)..."
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $ProgressPreference = 'SilentlyContinue'
  $url = if ($env:FACTORAMA_MAJ_URL) { $env:FACTORAMA_MAJ_URL } else { "https://codeload.github.com/$repo/zip/refs/heads/main" }
  try { Invoke-WebRequest -UseBasicParsing $url -OutFile (Join-Path $tmp 'maj.zip') }
  catch { Say "Téléchargement impossible (Internet coupé ?). Rien n'a été modifié." 'Yellow'; return }
  Expand-Archive (Join-Path $tmp 'maj.zip') -DestinationPath $tmp
  $src = (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName
  if (-not (Test-Path "$src\dist\index.html") -or -not (Test-Path "$src\server\start.js")) { Say "La version téléchargée est incomplète. Rien n'a été modifié." 'Yellow'; return }
  $old = (Get-Content "$Root\package.json" -Raw | ConvertFrom-Json).version
  $new = (Get-Content "$src\package.json" -Raw | ConvertFrom-Json).version
  Say "     Version actuelle $old, nouvelle version $new" 'Green'

  Say '2/4  Arrêt de FACTORAMA et sauvegarde de la base...'
  Stop-Server
  $bk = Join-Path $Data ("sauvegardes\avant-mise-a-jour-" + (Get-Date -Format 'yyyy-MM-dd_HH-mm'))
  New-Item -ItemType Directory -Force $bk | Out-Null
  Get-ChildItem $Data -Filter 'factorama.db*' -File -ErrorAction SilentlyContinue | Copy-Item -Destination $bk
  Say "     Sauvegarde : $bk" 'Green'

  Say '3/4  Remplacement du programme (vos données ne sont pas touchées)...'
  foreach ($d in 'dist', 'server', 'public', 'src', 'docs', 'outils', 'Pour Mac') {
    if (Test-Path "$src\$d") { & robocopy "$src\$d" "$Root\$d" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null; if ($LASTEXITCODE -ge 8) { throw "copie de $d impossible" } }
  }
  Get-ChildItem $src -File | Copy-Item -Destination $Root -Force
  Remove-Item -Recurse -Force $tmp

  Say '4/4  Redémarrage...'
  if (Start-Server) { Title "FACTORAMA est à jour (version $new)."; Start-Process "http://localhost:$Port" }
}

try {
  switch ($Action) {
    'install' { Do-Install }
    'admin' { Do-Admin }
    'update' { Do-Update }
    'stop' { Stop-Server; if (-not $Quiet) { Title 'FACTORAMA est arrêté.'; Say 'Pour le relancer : Demarrer-FACTORAMA.' } }
    'start' {
      if ((Start-Server) -and -not $Quiet) {
        $u = Office-Urls
        Title 'FACTORAMA est lancé.'
        Say "Sur les postes du bureau : $($u.name)" 'White'
        Start-Process "http://localhost:$Port"
      }
    }
  }
} catch {
  Say ("Problème : " + $_.Exception.Message) 'Yellow'
  if ($Quiet) { Add-Content -Path $Log -Value ((Get-Date -Format s) + ' ' + $_.Exception.Message) -ErrorAction SilentlyContinue }
}
