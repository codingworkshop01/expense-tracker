# FinTrack-কে Hablu VPS-এ publish করে। Project root থেকে চালান:
#   pwsh -File deploy/deploy-hablu.ps1
# লাগবে: ~/.ssh/config-এ `hablu-vps` host, .env-এ VITE_SUPABASE_*, আর server-এ /srv/fintrack/web stack চালু।
$ErrorActionPreference = 'Stop'

npm run build
if ($LASTEXITCODE) { throw 'Build failed' }

tar -czf site.tgz -C dist .
scp site.tgz hablu-vps:/tmp/fintrack-site.tgz
if ($LASTEXITCODE) { throw 'Upload failed' }

# আগে আলাদা folder-এ খোলে, তারপর site/-এর জিনিস বদলায় (folder নিজে না, তাই container-এর mount ঠিক থাকে)
ssh hablu-vps 'set -e; d=/srv/fintrack/web/site; mkdir -p "$d"; t=$(mktemp -d); tar -xzf /tmp/fintrack-site.tgz -C "$t"; find "$d" -mindepth 1 -delete; cp -a "$t"/. "$d"/; chmod -R a+rX "$d"; rm -rf "$t" /tmp/fintrack-site.tgz'
if ($LASTEXITCODE) { throw 'Publish failed' }

Remove-Item site.tgz
Write-Host 'Live: https://fintrack.hablu-programmer.com'
