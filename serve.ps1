param(
  [int]$Port = 8765,
  [string]$Root = $PSScriptRoot,
  [string]$Default2GisKey = $env:DGIS_API_KEY
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$mimeTypes = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.mjs'  = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.png'  = 'image/png'
  '.webp' = 'image/webp'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.woff2'= 'font/woff2'
}

$dgisProxyRoutes = @{
  '/api/2gis/items'   = 'https://catalog.api.2gis.com/3.0/items'
  '/api/2gis/geocode' = 'https://catalog.api.2gis.com/3.0/items/geocode'
  '/api/2gis/byid'    = 'https://catalog.api.2gis.com/3.0/items/byid'
  '/api/2gis/regions' = 'https://catalog.api.2gis.com/2.0/region/search'
}

function Send-Response($response, [int]$statusCode, [string]$contentType, [byte[]]$bytes) {
  try {
    $response.StatusCode = $statusCode
    $response.ContentType = $contentType
    $response.Headers.Add('Cache-Control', 'no-cache')
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {
    # Client aborted/disconnected mid-response; ignore cleanly
  } finally {
    try { $response.Close() } catch {}
  }
}

function Handle-2GisProxy($request, $response, [string]$targetBase) {
  $rawQuery = $request.Url.Query.TrimStart('?')
  $hasKey = $rawQuery -match '(?:^|&)key=[^&]+'
  $hasLocale = $rawQuery -match '(?:^|&)locale=[^&]+'

  $parts = @()
  if (-not [string]::IsNullOrWhiteSpace($rawQuery)) {
    $parts += $rawQuery
  }
  if (-not $hasKey -and -not [string]::IsNullOrWhiteSpace($Default2GisKey)) {
    $parts += "key=$([uri]::EscapeDataString($Default2GisKey))"
  }
  if (-not $hasLocale) {
    $parts += 'locale=ru_RU'
  }

  $upstreamUrl = $targetBase + '?' + ($parts -join '&')

  try {
    $req = [System.Net.WebRequest]::Create($upstreamUrl)
    $req.Method = 'GET'
    $req.Timeout = 12000
    $req.Accept = 'application/json'
    $req.UserAgent = 'GorizontApp/2.0'
    $req.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip -bor [System.Net.DecompressionMethods]::Deflate

    $upstreamResp = $req.GetResponse()
    try {
      $stream = $upstreamResp.GetResponseStream()
      $ms = New-Object System.IO.MemoryStream
      $stream.CopyTo($ms)
      $bytes = $ms.ToArray()
      $ms.Dispose()
      $code = [int]$upstreamResp.StatusCode
      Send-Response $response $code 'application/json; charset=utf-8' $bytes
    } finally {
      $upstreamResp.Close()
    }
  } catch [System.Net.WebException] {
    $errCode = 502
    $errBody = '{"meta":{"code":502,"error":{"message":"2GIS upstream error"}}}'
    if ($_.Exception.Response) {
      try {
        $errCode = [int]$_.Exception.Response.StatusCode
        $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream(), [System.Text.Encoding]::UTF8)
        $errBody = $sr.ReadToEnd()
        $sr.Close()
      } catch {
      }
    }
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($errBody)
    Send-Response $response $errCode 'application/json; charset=utf-8' $bytes
  } catch {
    Write-Host "PROXY_ERR: $($_.Exception.Message) | url=$upstreamUrl"
    $safeMsg = ($_.Exception.Message -replace '"', "'")
    $errBody = "{`"meta`":{`"code`":500,`"error`":{`"message`":`"$safeMsg`"}}}"
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($errBody)
    Send-Response $response 500 'application/json; charset=utf-8' $bytes
  }
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Gorizont dev server running at $prefix (root: $Root, 2GIS proxy enabled)"

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    try {
      $request = $context.Request
      $response = $context.Response
      $pathLower = $request.Url.AbsolutePath.ToLowerInvariant()

      if ($dgisProxyRoutes.ContainsKey($pathLower)) {
        Handle-2GisProxy $request $response $dgisProxyRoutes[$pathLower]
        continue
      }

      $relPath = [uri]::UnescapeDataString($request.Url.AbsolutePath.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($relPath)) {
        $relPath = 'index.html'
      }

      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $relPath))
      $rootFull = [System.IO.Path]::GetFullPath($Root)

      if (-not $fullPath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes('Not Found')
        Send-Response $response 404 'text/plain; charset=utf-8' $bytes
        continue
      }

      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($fullPath)
      Send-Response $response 200 $contentType $bytes
    } catch {
      try { $context.Response.Abort() } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
