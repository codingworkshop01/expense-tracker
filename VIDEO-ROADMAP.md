# Masterclass Roadmap: Voice দিয়ে Daily Expense Tracker PWA, তারপর hosting.com VPS-এ Live

> Spec: `SPEC.md` (project-এ `docs/SPEC.md` হিসেবে রাখবেন)। এই file presenter আর editor-এর জন্য।
> Deploy file: `deploy/` folder (project-এ হুবহু copy করবেন)।

## শব্দকোষ (video-তে এক লাইনে বলার মতো)

| শব্দ | সহজ মানে |
|------|----------|
| **PWA** | এমন website যেটা phone-এ app-এর মতো install হয়, icon থাকে, internet ছাড়াও খোলে। |
| **Service Worker** | Browser-এর ভেতরের ছোট একটা helper। App-এর file জমিয়ে রাখে, তাই offline-এও app খোলে। |
| **Manifest** | App-এর পরিচয়পত্র: নাম, icon, রঙ। এটা দেখেই phone বোঝে যে এটা install করা যায়। |
| **VPS** | Internet-এ ভাড়া নেওয়া নিজের একটা computer, যেটা ২৪ ঘণ্টা চালু থাকে। |
| **Domain / DNS** | মানুষের মনে রাখার মতো ঠিকানা (expense.example.com)। DNS এই নামকে VPS-এর IP-র সাথে জুড়ে দেয়। |
| **HTTPS** | তালা-চিহ্নওয়ালা নিরাপদ connection। PWA install হওয়ার জন্য এটা বাধ্যতামূলক। |
| **SSH** | নিজের PC থেকে VPS-এ command চালানোর উপায়। |
| **Build** | আমাদের code থেকে browser-এর জন্য তৈরি HTML/JS file বানানো (`out/` folder)। |

## 0. Recording-এর আগে প্রস্তুতি (camera-র বাইরে)

| কী | কেন |
|----|-----|
| Node.js 22 LTS install (nodejs.org), তারপর `node -v` | Next.js চালাতে লাগে। Script-এ "Node লাগবে না" লেখা আছে, সেটা কেটে দিন। |
| **Windows হলে:** PowerShell-এ একবার `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` | না দিলে `npx` চালালে "running scripts is disabled" error আসে, আর Step 2-এই demo আটকে যাবে। Viewer-দেরও এটা বলে দিন। |
| Antigravity-তে voice mode চালু আছে কিনা test করা | Voice mode ধাপে ধাপে সব account-এ আসছে, আর শুধু **local conversation**-এ কাজ করে। |
| খালি folder `expense-tracker/` বানিয়ে তার ভেতরে `docs/SPEC.md` আর `deploy/` রাখা | Agent শুরুতেই spec পড়বে, তাই মুখে কম বলতে হবে, ফলও predictable হবে। |
| Icon আগে বানিয়ে `public/icons/`-এ রাখা (192, 512, maskable 512, apple 180) | Agent PNG icon ভালো বানাতে পারে না, এখানে সময় নষ্ট হয়। |
| Domain ঠিক করা (নিচে "Domain" অংশ দেখুন) | DNS ছড়াতে সময় লাগে, তাই আগেই করে রাখা ভালো। |
| প্রতি phase শেষে folder-এর backup (`phase-1-done/` …) | Demo আটকে গেলে পরের phase থেকে শুরু করা যায়। |
| Permission: terminal command চালানোর আগে agent জিজ্ঞেস করবে | Beginner-দের জন্য নিরাপদ, আর voice-এ "yes, run it" বলার মুহূর্তটাও দেখানো যায়। |

### Domain: কেন লাগে, কোথা থেকে নেবেন
- **কেন:** HTTPS ছাড়া phone-এ app install হবে না, আর HTTPS certificate পেতে domain লাগে (শুধু IP দিয়ে হয় না)।
- **আমাদের জন্য:** নতুন কিছু কিনতে হবে না। `expense.hablu-programmer.com` subdomain ব্যবহার করব (নিচে Part B)।
- **Viewer-দের জন্য:** যেকোনো registrar থেকে একটা domain কিনতে হবে (`.com` বছরে মোটামুটি ১,২০০ থেকে ১,৫০০ টাকা)। hosting.com domain বিক্রি করলে সেখান থেকেই নেওয়ার কথা বলা যায়, এটা sponsor-এর জন্যও ভালো। Video-র আগে hosting.com-এর সাথে এটা নিশ্চিত করে নিন। Domain-এর DNS panel-এ একটা **A record** লাগবে: `expense → VPS-এর IP`।

## 1. Build phase (Antigravity Voice), মোট ~২৫ মিনিট

প্রতি step-এ: **মুখে prompt বলুন**, তারপর agent-এর Artifact দেখান (plan, screenshot বা recording)। Prompt ছোট রাখা হয়েছে, কারণ বিস্তারিত SPEC-এ আছে।

### Step 1: Plan (২ min)
> Read docs/SPEC.md. Then show me a short implementation plan and the file structure. Don't write code yet.

দেখান: Implementation Plan artifact। Plan-এ একটা comment দিন: *"Default filter should be This month."* এতে দেখানো যায় plan-এ comment দিয়েই agent-কে steer করা যায়।

### Step 2: Project + মূল app (৫ min)
> Looks good. Create the Next.js app with JavaScript and Tailwind, set static export, and build the form, the expense list and the total in Taka at the top. Clean, modern, dark design.

Agent `npx create-next-app` চালানোর আগে permission চাইবে। মুখে বলুন "Yes, run it"।

### Step 3: Browser test, video-র মূল মুহূর্ত (৩ min)
> Run the app, open it in the browser, add three test expenses, and tell me if everything works.

### Step 4: Save, delete, আর মাঝপথে steer (৩ min)
> Save the expenses in local storage so they stay after refresh. Add a delete button on each item with a confirm.

কাজ চলার মাঝখানে বলুন: **"Actually, make the delete button red."**

### Step 5: Chart + filter (৩ min)
> Add a pie chart of spending by category using Recharts, and filter tabs for Today, This month and All.

### Step 6: PWA বানানো (৪ min)
> Make it a Progressive Web App: add the manifest with the icons in public/icons, and the service worker from the spec so it works offline. Register it only in production.

তারপর:
> Build it, serve the out folder, and check in DevTools that the manifest has no errors, the service worker is active, and the app loads offline.

দেখান: DevTools-এর Application tab, Offline-এ tick দিয়ে reload করলেও app চলছে।

### Step 7: Mobile test + polish (৩ min)
> Test everything again on a mobile screen size. Fix any bugs and give me a short summary of what you changed.

**শেষ shot:** নিজে click করে চালান, refresh দিলেও data আছে দেখান, Editor View খুলে বলুন "আমি এক লাইনও লিখিনি"।

## 2. Sponsor segment: hosting.com VPS-এ Live

দুইটা পথ আছে, কিন্তু app একই (`out/` folder):

| | Part A: নতুন VPS (viewer যা করবে) | Part B: Hablu VPS (আমরা যেখানে আসলে host করছি) |
|--|--|--|
| Server | hosting.com Unmanaged VPS, সবচেয়ে ছোট plan, Ubuntu 22.04 | আমাদের hosting.com VPS (Ubuntu 24.04, ইতিমধ্যে চালু) |
| HTTPS | Caddy (script নিজে install করে) | আগে থেকে চালু Traefik (`mytlschallenge`) |
| URL | `https://expense.<viewer-এর domain>` | `https://expense.hablu-programmer.com` |
| Setup | ২টা command | একবারই ৩টা command (camera-র বাইরে) |
| প্রতিবার deploy | ৪টা command (agent-কে voice-এ বললেও হয়) | `pwsh -File deploy/deploy-hablu.ps1` |

> **Recording-এর নিরাপত্তা:** Hablu VPS আমাদের production server (www, api, support, n8n সব এখানে)। Video-তে এর IP, `docker ps`, `/srv`-এর ভেতরের জিনিস বা কোনো `.env` যেন না আসে। On-camera শুধু `deploy-hablu.ps1` চালান। এটা `hablu-vps` alias ব্যবহার করে, তাই IP দেখা যায় না। Part A-র ধাপগুলো দেখাতে চাইলে আলাদা একটা ছোট VPS নিন (sponsor হয়তো একটা দিতে পারে)।

### Part A: নতুন hosting.com VPS (viewer-দের দেখানোর জন্য)

1. **Pricing ও offer:** Description-এর link → hosting.com → VPS Hosting → Unmanaged। Server-এ শুধু file serve হয়, Node চলে না, তাই সবচেয়ে ছোট plan-ই যথেষ্ট। এটা video-তে বলুন।
2. **কেনা:** bKash, Nagad বা bank দিয়ে payment, promo code দিলে বাড়তি 5% ছাড়। OS: **Ubuntu 22.04 LTS**। VPS money-back guarantee-র আওতায় পড়ে না, তাই কেনার আগে spec দেখে নিতে বলুন।
3. **DNS:** domain panel-এ `A  expense  →  <VPS IP>`।
4. **Server setup: মাত্র ২টা command** (project folder থেকে, Windows PowerShell বা Mac Terminal):
   ```
   scp deploy/setup-server.sh root@<VPS_IP>:
   ssh root@<VPS_IP> "bash setup-server.sh expense.yourdomain.com"
   ```
   Script নিজেই Caddy install করে, firewall চালু করে, HTTPS সাজায়। Viewer-কে কিছু টাইপ করে মেলাতে হয় না।
5. **App upload: ৪টা command** (Windows আর Mac দুটোতেই চলে, `tar` দুটোতেই built-in আছে):
   ```
   npm run build
   tar -czf site.tgz -C out .
   scp site.tgz root@<VPS_IP>:/tmp/
   ssh root@<VPS_IP> "rm -rf /var/www/expense/* && tar -xzf /tmp/site.tgz -C /var/www/expense && rm /tmp/site.tgz"
   ```
   চাইলে voice-এ বলুন: *"Build the app and upload it to my server root@<VPS_IP> using the four commands in the roadmap."*
6. **Live প্রমাণ:** নিচের "শেষ shot" দেখুন।

### Part B: Hablu VPS (আমাদের আসল hosting)

**একবারই, camera-র বাইরে:**
1. **Cloudflare DNS:** `A  expense  →  103.118.16.55`, Proxy status **DNS only (ধূসর মেঘ)**। Traefik-এর `tlschallenge`-এ certificate নিতে VPS-এর সাথে সরাসরি যোগাযোগ লাগে। কমলা মেঘ (proxy) চালু থাকলে certificate পাওয়া যাবে না।
2. **Server-এ stack বসানো** (project folder থেকে):
   ```powershell
   ssh hablu-vps 'mkdir -p /srv/expense-tracker/site'
   scp deploy/hablu-vps/compose.yaml deploy/hablu-vps/nginx.conf hablu-vps:/srv/expense-tracker/
   ssh hablu-vps 'cd /srv/expense-tracker && docker compose up -d'
   ```
   এতে container `expense-tracker-web` (nginx) `edge` network-এ যুক্ত হয়, আর Traefik নিজে থেকেই `expense.hablu-programmer.com`-এর certificate নেয়। বাকি কোনো service-এ হাত পড়ে না। নামকরণ VPS-এর নিয়ম মেনে: এটা Hablu Programmer-এর অংশ না, তাই নামে `hablu-` prefix নেই।
3. **ops docs আপডেট** (owner-এর সিদ্ধান্ত): `ops/ARCHITECTURE.md`-এর layout আর containers table-এ `/srv/expense-tracker` যোগ করা। চাইলে monitoring-এর `TLS_DOMAINS`/`SERVICES`-এও যোগ করা যায়, তাহলে certificate বা site down হলে Telegram alert আসবে।

**প্রতিবার deploy (on-camera, ১টা command):**
```powershell
pwsh -File deploy/deploy-hablu.ps1
```
Script build করে, upload করে, আর site বদলায়। Upload ব্যর্থ হলে পুরোনো site যেমন ছিল তেমনই থাকে।

**সরিয়ে ফেলতে (video শেষে দরকার না থাকলে):** `ssh hablu-vps 'cd /srv/expense-tracker && docker compose down'`, তারপর folder আর DNS record মুছে দিন।

### শেষ shot (দুই পথেই একই)
Phone-এ `https://expense...` খুলুন → "Install app" বা "Add to Home Screen" → Home Screen-এর icon থেকে app খুলুন → airplane mode চালু করেও চলছে দেখান।

> নতুন version deploy করলে: `public/sw.js`-এ `CACHE = 'expense-v2'` করুন, তারপর deploy। এতে user-দের phone-এ পুরোনো cache মুছে নতুন version আসবে।

## 3. Timeline (editor-এর জন্য)

| Segment | সময় |
|---------|------|
| Intro + sponsor mention | ২ min |
| Antigravity কী, কেন, কীভাবে কাজ করে (৬টা অংশ) + শব্দকোষ | ৭ min |
| Setup (download, sign in, model, permission, mic, Node, execution policy) | ৫ min |
| Build Step 1–7 | ~২৫ min |
| hosting.com: কেনা, setup, deploy, phone-এ install | ~১০ min |
| Outro: পরে কী করা যায় (login, cloud sync, budget alert) | ১ min |

## 4. Script-এ যা বদলাতে হবে
- "আমাদের demo plain HTML/CSS/JS, তাই কিছু লাগবে না": এখন **Next.js + PWA**, তাই Node.js install আর (Windows-এ) execution policy, দুটোই লাগবে।
- Step 2-এর currency comment আর লাগবে না, কারণ spec-এ লেখা আছে। এর বদলে default filter নিয়ে comment দিন।
- Step 6 (PWA) নতুন। "কেন PWA" (SPEC-এর ১ নম্বর section) ৩০ সেকেন্ডে বলে দিন।
- Sponsor-এর point 6 এখন Part A (viewer) আর Part B (আমাদের hosting) হিসেবে ভাঙা।
