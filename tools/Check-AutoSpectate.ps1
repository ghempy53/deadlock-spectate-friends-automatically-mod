# Read-only. Works from a PowerShell prompt without a mod manager or a running game.
# Paste the whole block into Windows PowerShell 5.1 or newer. For a different
# Steam library, edit the path below or pass the citadel folder as the first argument.
& {
    param([string]$root = 'C:\Program Files (x86)\Steam\steamapps\common\Deadlock\game\citadel')
    $ErrorActionPreference = 'Stop'
    # The first entry is the current Standard download. Keep old hashes for upgrades.
    $known = [ordered]@{
        'c3555c55323efb62e95147c3f84ec924912fe07c8222ace52aff712cc372312a' = 'Standard v22'
        '2e0d254b6dd596260a6b4240552caf38db1190198160b3408907eee5b43692ff' = 'Standard v21'
        'd06106e8681218420fdeb03bf4fb30c2d0d9ab51726b23bf67568af7c1c907fe' = 'Standard v21 (earlier Escape menu build)'
        'dd48a8a7fb1c239e76db2aed42a5a11bab74e83bc8cb2b0ca89b504aaae4630b' = 'Standard v20'
        'd52f67694d47ad1d0018edb139e22ec7e1e3112a943a5a96d64f7d1833245ff0' = 'Standard v19'
        '3c1c52bda94e05ee01d537d7fb2aedaa7ff76c71988b7a0a4617e1d7aebdf2ca' = 'Standard v19 (earlier local build)'
        '80286efbaffbe16e2234199e0fc6a30f4f636fe01d954d09aaca9e5f65336c72' = 'Standard v18'
        '8ef7d6219b9ab9cede852cb16b4a7f2925edbb46120d3f55dd7950c1870f796a' = 'Standard v18 (earlier local build)'
        '1b2a5bcfd7e8c38a96ffdb2d739377d429ed2b1d1d74f15c63faebc95e797aff' = 'Standard v17'
        '52857f7a6d7cc2c0ee8fbd37e2cdbf973bb6f6af7189cc583f9e6c6a9a09ece4' = 'Sandbox Check v16'
        'df554e6f6cedd6a956f356e9d0ea51f4b676cb6b75a27be20e0b9a2f56b907d0' = 'Standard v16'
        '0863dadb2c282352c01c2464d29a48ddd63d228a94f5a4e4ad4707cf680ba943' = 'Sandbox Check v15'
        '5d8a5ca8b70016e129dc0ad1aaeec0f96da6bb5845bcb4b393b37a9661fbc826' = 'Standard v15'
        'e3cb5d2c74b555d0bcb7e55ecaa237cfb0d7ad9e50d1db25ff33d82ece0c48ee' = 'Sandbox Check v14'
        'a0eb3bd0ed84bdafc83cfa3d6342da197450a07000f6c350dd28e98659cfabbe' = 'Standard v14'
        '4e927f49fc5ce9a03472d1b10c4f8bf0430ba58da29c7fc91f252160f2b9c1a7' = 'Sandbox Check v13'
        '522267a2e93417335c6319f2cf874963ab07ffe122f930ebe87c8fb19fdb3e87' = 'Standard v13'
        '3a1db5be2e568d5140d696430a9db015eca61f43ed9d2799e4e79dad5a658611' = 'Sandbox Check v12'
        '85c8d29fa2dd11f49bd8c183ea246e082adf89ea11eb4b47ac25048185f0c543' = 'Standard v12'
        'df17825c42386d266420db27d4c8e55ccfa270a9dc6c3fdb9f770510258a4745' = 'Sandbox Check v11'
        '7e5636e623c4ad03dca9076dd2dc44c77acc364ee881f2dab246e0af13641779' = 'Standard v11'
        'e7e5d0a8bfaa72d32995cb734526c30e00b8ac8e8148ec8c43863f11e696a680' = 'Sandbox Check v10'
        '4fab5d374a971b2f6c45fe04feefa2f539fd2841ab5fdfa23696784d42b77598' = 'Standard v10'
        'c6505df07c5ace92d947f60700ccd2b740f7eefbfc2d90bd70459bcdaae0f7c5' = 'Sandbox Check v9'
        'd471907ddeb951f9736633c510cf3ede6938ac30d8052dcc510d5a9973bb8c50' = 'Standard v9'
        'b580784f3cd89837fbc173daf1016a636820975e5020f26285222f53fbafff24' = 'Sandbox Check preview v9'
        'c7eca03d60bcebb22fd292027987f82ca945ab15248e3ad5b6c2aa1c3a2d4763' = 'Standard preview v9'
        'e34b5072e8e96167bee4024ede5ea4b9614a7fedae3d930c795b60ae3222d624' = 'Sandbox Check v8'
        '8799500882a4e9c596453209733440d8faf4743af26cd81417a13736a1032089' = 'Standard v8'
        '1de8d0242ab52f40cff68db30bbe655ac32a529d9116848fbb314a60c860c6a8' = 'Sandbox Check v7'
        'cbc283c92b3846ac4d973b2d3430b35924da7277ddacc87054125fb948cd0fc1' = 'Standard v7'
        'f3d74cb9bb2bb7b541d3302e01c7153b522cc6ad74cdf36b584bb16674939d41' = 'Sandbox Check v6'
        '127af81764ef20b85688aec3bdae04c10b95d542ff859d530fb064c516db4945' = 'Standard v6'
        'ab3e149e1cfdb71526a50a566590519f7ec21d0bfa84ae45fb276924f289167c' = 'Sandbox Check v5'
        'cec29a7bb3b165288f4a03808e05ed5e699308487db7dc72d6283a1576622c27' = 'Standard v5'
        '241a34389746e445b2c064850aa456239dae506ff5dafaf4631c5c6cfaf5397b' = 'Sandbox Check v4'
        'f7dc55f01c31a758d3cbbf2a9a22662b408ecb1209126c745d39715f67bb29be' = 'Standard v4'
        '0d523fc9fc64410718927fb34d2bfa86a4b04ff1206b01d13c35137bcfa1d6df' = 'Sandbox Check v3'
        '28639642c2e8ce95c16b08c16bdfe99a523130b3edb3bc43df18fabe4935d23a' = 'Standard v3'
        'af11651da9f2518e05393ae1fb3babc032c39804bc351c34f71f513d2d4a90c4' = 'Sandbox Check v2'
        '47344793f51357f33f71b526ba2d82297077b60c8cc6932e49a9776387682bc5' = 'Standard v2'
        '4e0bad8b89f5f3a980c8c101b11c3ec41b9880484788577ab79a6188aea2f37d' = 'Older standard v2'
        '24908598e48371d48f93feeac8b9b2ebfb63270790ad5199d7d23d753e3cdfd9' = 'Original standard'
    }
    $currentHash = @($known.Keys)[0]
    $current = $known[$currentHash]
    $watch = [ordered]@{
        'panorama/layout/citadel_hud_top_bar.vxml_c' = 'Top bar'
        'panorama/scripts/auto_spectate.vjs_c' = 'Original script'
        'panorama/layout/base_hud.vxml_c' = 'Base HUD'
        'panorama/scripts/auto_spectate_root.vjs_c' = 'Root script'
        'panorama/layout/hud.vxml_c' = 'HUD'
        'panorama/layout/hud_spectate_bar.vxml_c' = 'Spectator bar'
        'panorama/layout/citadel_hud_top_bar_player.vxml_c' = 'Portrait'
        'panorama/layout/citadel_hud_top_bar_team.vxml_c' = 'Team'
        'panorama/styles/citadel_hud_top_bar.vcss_c' = 'Top bar CSS'
    }

    # Only read the directory index. VPKs group names by extension and then folder.
    function Read-SpectateIndex($file) {
        $stream = [IO.File]::Open($file.FullName, 'Open', 'Read', 'ReadWrite')
        try {
            $reader = [IO.BinaryReader]::new($stream)
            if ($reader.ReadUInt32() -ne 0x55AA1234) { throw 'Invalid VPK header' }
            $version = $reader.ReadUInt32()
            $size = $reader.ReadUInt32()
            if ($version -eq 2) { $stream.Position = 28 }
            elseif ($version -ne 1) { throw 'Unknown VPK version' }
            if ($size -lt 1 -or $size -gt 64MB -or $size -gt $stream.Length - $stream.Position) {
                throw 'Invalid or oversized VPK index'
            }
            $data = $reader.ReadBytes($size)
        } finally { $stream.Dispose() }

        # ASCII maps every byte to one character, preserving offsets even for non-ASCII names.
        $tree = [Text.Encoding]::ASCII.GetString($data)
        $pos = 0
        function Read-Name([ref]$offset) {
            $start = $offset.Value
            $end = $tree.IndexOf([char]0, $start)
            if ($end -lt 0) { throw 'Incomplete name' }
            $offset.Value = $end + 1
            $tree.Substring($start, $end - $start)
        }
        while ($ext = Read-Name ([ref]$pos)) {
            while ($dir = Read-Name ([ref]$pos)) {
                $dir = $dir.Replace('\','/')
                while ($name = Read-Name ([ref]$pos)) {
                    if (($pos + 18) -gt $size -or [BitConverter]::ToUInt16($data, $pos + 16) -ne 65535) {
                        throw 'Invalid entry'
                    }
                    $pos += 18 + [BitConverter]::ToUInt16($data, $pos + 4)
                    $path = "$dir/$name.$ext"
                    if ($watch.Contains($path)) { $watch[$path] }
                }
            }
        }
        if ($pos -ne $size) { throw 'Unexpected end of index' }
    }

    if (!(Test-Path -LiteralPath $root -PathType Container)) { 'Game folder missing. Check the citadel path.'; return }
    $config = Join-Path $root 'gameinfo.gi'
    if (!(Test-Path -LiteralPath $config)) { 'Missing gameinfo.gi. Check the game folder.'; return }
    $text = (Get-Content -LiteralPath $config -Raw) -replace '(?m)//.*$',''
    $block = [regex]::Match($text, '(?is)"?SearchPaths"?\s*\{([^}]*)\}').Groups[1].Value
    $paths = @([regex]::Matches($block, '(?im)^\s*"?Game"?\s+"?citadel(?:[/\\](custom|addons))?"?(?=\s|$)') |
        ForEach-Object { if ($_.Groups[1].Value) { $_.Groups[1].Value.ToLowerInvariant() } else { 'stock' } })
    "Game search order = $($paths -join ' > ')"
    $count = 0
    $failed = 0
    $owners = @{}
    $copies = @()
    $verifiedRoots = @()
    $unknown = @()
    $loose = @{}
    $scripts = @()
    $stock = [array]::IndexOf($paths, 'stock')
    if ($stock -lt 0) { 'Could not find the stock citadel path. Check gameinfo.gi.'; return }
    foreach ($folder in 'custom','addons') {
        $where = Join-Path $root $folder
        if (!(Test-Path -LiteralPath $where -PathType Container)) { "$folder folder absent"; continue }
        $priority = [array]::IndexOf($paths, $folder)
        $enabled = $priority -ge 0 -and $priority -lt $stock
        if (!$enabled) { "Skipping $folder for priority comparisons. No Game entry before stock." }
        foreach ($path in $watch.Keys) {
            if ($enabled -and (Test-Path -LiteralPath (Join-Path $where $path) -PathType Leaf)) {
                "LOOSE file in $folder = $path"
                $loose[$watch[$path]] = $true
            }
        }
        foreach ($file in Get-ChildItem -LiteralPath $where -File -Force | Sort-Object Name) {
            $id = "$folder/$($file.Name)"
            if ($file.Name -notmatch '^pak(0[1-9]|[1-9][0-9])_dir\.vpk$') {
                if ($file.Name -match '^pak\d+_dir\.vpk\.|auto[-_]spectate') {
                    "Unexpected filename = $id"
                }
                continue
            }
            $number = [int]$Matches[1]
            $count++
            try {
                $found = @(Read-SpectateIndex $file)
                if ($found -contains 'Original script' -or $found -contains 'Root script') {
                    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash
                    $variant = $known[$hash]
                    if (!$variant) {
                        $variant = 'Unknown build'
                        if ($enabled) { $unknown += $id }
                    } elseif ($enabled) {
                        if ($found -contains 'Root script') { $verifiedRoots += $id }
                        if ($hash -eq $currentHash) { $copies += $id }
                        else { "HOLD. Older Auto Spectate package = $id ($variant)." }
                    }
                    "$id = $variant ($($file.Length) bytes, SHA256 $($hash.Substring(0,12)))"
                    if (!$enabled) { "Outside active mod paths before stock = $id" }
                }
                if (!$enabled) { continue }
                if ($found -contains 'Original script' -or $found -contains 'Root script') { $scripts += $id }
                foreach ($part in $found) {
                    if (!$owners.ContainsKey($part)) { $owners[$part] = @() }
                    $owners[$part] += [pscustomobject]@{ Id=$id; Rank=$priority*100+$number }
                }
            } catch {
                if ($enabled) { $failed++ }
                "Unreadable index or file = $id"
            }
        }
    }
    "Checked $count numbered VPKs. Unreadable before stock $failed."
    if (!$copies.Count) { "No verified $current in the numbered VPKs before stock." }
    if ($scripts.Count -gt 1) { "Multiple Auto Spectate packages = $($scripts -join ', ')" }
    foreach ($key in $watch.Values) {
        if (!$owners.ContainsKey($key)) { continue }
        $ordered = @($owners[$key] | Sort-Object Rank)
        $label = if ($ordered.Count -gt 1 -or $loose[$key]) { 'OVERLAP' } else { 'Found' }
        "$label [$key] = $($ordered.Id -join ', ')"
    }
    $baseMods = @($owners['Base HUD'] | Where-Object { $_ -and $_.Id -notin $verifiedRoots })
    if ($unknown.Count) { "HOLD. Identify before replacing = $($unknown -join ', ')" }
    if ($baseMods.Count -or $loose['Base HUD']) {
        'HOLD. Another file provides the base HUD.'
    } elseif ($failed -or $scripts.Count -gt 1 -or $loose['Root script'] -or $loose['Original script']) {
        'HOLD. Resolve unreadable files or extra scripts first.'
    } elseif (!$unknown.Count -and $copies.Count -eq 1) {
        "One verified $current. No other base HUD provider found in the checked paths."
    }
    'File inspection only. No changes made.'
} @args
