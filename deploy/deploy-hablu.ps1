# Expense tracker-কে Hablu VPS-এ publish করে। Project root থেকে চালান:
#   pwsh -File deploy/deploy-hablu.ps1
# লাগবে: ~/.ssh/config-এ `hablu-vps` host, আর একবার server setup (VIDEO-ROADMAP দেখুন)।
$ErrorActionPreference = 'Stop'

npm run build
if ($LASTEXITCODE) { throw 'Build failed' }

tar -czf site.tgz -C out .
scp site.tgz hablu-vps:/tmp/expense-site.tgz
if ($LASTEXITCODE) { throw 'Upload failed' }

# আগে আলাদা folder-এ খোলে, তারপর site/-এর জিনিস বদলায় (folder নিজে না, তাই container-এর mount ঠিক থাকে)
ssh hablu-vps 'set -e; d=/srv/expense-tracker/site; t=$(mktemp -d); tar -xzf /tmp/expense-site.tgz -C "$t"; find "$d" -mindepth 1 -delete; cp -a "$t"/. "$d"/; chmod -R a+rX "$d"; rm -rf "$t" /tmp/expense-site.tgz'
if ($LASTEXITCODE) { throw 'Publish failed' }

Remove-Item site.tgz
Write-Host 'Live: https://expense.hablu-programmer.com'
