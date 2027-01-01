# Serves this folder to this computer's own browser, so the game can be played without putting it on the web. Started by "Play local.bat".
# Runs in the PowerShell that comes with Windows (5.1) and in newer ones; nothing to install. Only this computer can reach it.
#   -Port 8001    another port. A port has saves of its own in the browser, so keep to the usual one.
#   -NoBrowser    does not open the page
# The browser is told to keep no copies (no-store): a refresh always shows the files as they are now.
param([int]$Port = 8000, [switch]$NoBrowser)

$root = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$inside = $root.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.webp' = 'image/webp'
  '.woff2' = 'font/woff2'; '.mp3' = 'audio/mpeg'
}

$server = New-Object Net.HttpListener
$server.Prefixes.Add("http://localhost:$Port/")
try { $server.Start() }
catch {
  Write-Host "Could not start on port $Port. Is another window of the local game still open? Close it and try again."
  Write-Host $_.Exception.Message
  exit 1
}
Write-Host "Sink or Soar runs from $root"
Write-Host "at http://localhost:$Port/"
Write-Host "Refresh the page to see a change. Close this window to stop."
if (-not $NoBrowser) { Start-Process "http://localhost:$Port/" }

while ($server.IsListening) {
  $call = $server.GetContext()
  $answer = $call.Response
  try {
    $name = [Uri]::UnescapeDataString($call.Request.Url.AbsolutePath).TrimStart('/')
    $file = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $name))
    if ([IO.Directory]::Exists($file)) { $file = [IO.Path]::Combine($file, 'index.html') }
    $answer.Headers.Add('Cache-Control', 'no-store')
    # Nothing outside the folder, and not Git's own files.
    if (-not $file.StartsWith($inside) -or $name -match '(^|[\\/])\.' -or -not [IO.File]::Exists($file)) {
      $answer.StatusCode = 404
    }
    else {
      $type = $types[[IO.Path]::GetExtension($file).ToLower()]
      if (-not $type) { $type = 'application/octet-stream' }
      $bytes = [IO.File]::ReadAllBytes($file)
      $answer.ContentType = $type
      $answer.ContentLength64 = $bytes.Length
      if ($call.Request.HttpMethod -ne 'HEAD') { $answer.OutputStream.Write($bytes, 0, $bytes.Length) }
    }
  }
  catch { } # (the page was closed or refreshed while a file was on its way)
  finally { try { $answer.Close() } catch { } }
}
