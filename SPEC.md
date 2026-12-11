# Daily Expense Tracker (PWA): Product + Architecture Spec

> **Agent-এর জন্য:** এই file-টা project-এর `docs/SPEC.md`। প্রতিটা কাজের আগে এটা পড়ো। এখানে যা লেখা নেই, তা বানাবে না। কোনো সিদ্ধান্ত spec-এর সাথে না মিললে আগে জিজ্ঞেস করো। Code সহজ রাখবে, কারণ দর্শক beginner: JavaScript, ছোট component, আর পরিষ্কার নাম।

---

## 1. Product

**এক লাইনে:** একটা mobile-first web app, যেটা phone-এ install করা যায় (PWA)। এখানে দৈনিক খরচ Taka (৳)-তে লেখা যায়, category অনুযায়ী দেখা যায়, আর internet ছাড়াও চলে।

**User:** বাংলাদেশি student বা চাকরিজীবী, যে দিনের খরচ phone-এ টুকে রাখতে চায়। Login বা account লাগবে না।

**কেন PWA, native app না:**
- একটা Next.js codebase থেকেই web, Android আর iOS তিনটাই চলে (Home Screen-এ install হয়, offline কাজ করে)।
- Play Store বা App Store লাগে না। একটা VPS-এ রাখলেই সবার জন্য live, যা hosting.com sponsor segment-এর সাথে সরাসরি মেলে।
- একটা link share করলেই সবাই app পেয়ে যায়।

### 1.1 Scope: যা থাকবে (v1)

| # | Feature | Acceptance criteria |
|---|---------|---------------------|
| F1 | খরচ add | Form-এ থাকবে: Amount (৳, পূর্ণ সংখ্যা, 1 থেকে 10,000,000), Category (dropdown), Note (optional, সর্বোচ্চ 100 অক্ষর)। **Add Expense** চাপলে খরচ list-এ যোগ হবে আর form খালি হবে। Amount ভুল হলে field-এর নিচে error দেখাবে, ঠিক করলেই error চলে যাবে। |
| F2 | খরচের list | নতুন খরচ সবার উপরে। প্রতিটা row-তে থাকবে category, note, amount (৳) আর date ও time। |
| F3 | মোট খরচ | উপরে বড় করে, যেমন "Total ৳12,450"। Filter বদলালে total-ও বদলাবে। |
| F4 | Delete | প্রতিটা row-তে লাল **Delete** button থাকবে, চাপলে confirm চাইবে। |
| F5 | Save হয়ে থাকা | Refresh দিলে, browser বন্ধ করলে বা phone restart দিলেও data থেকে যাবে (localStorage)। |
| F6 | Pie chart | Category অনুযায়ী খরচ দেখাবে, active filter মেনে। খরচ না থাকলে empty state দেখাবে। |
| F7 | Filter | তিনটা option: **Today / This month / All**। Default থাকবে **This month**। |
| F8 | Installable PWA | Android-এর Chrome-এ "Install app" আসবে। iOS-এর Safari-তে "Add to Home Screen" দিলে নিজের icon আর নাম দেখাবে, browser bar ছাড়া খুলবে। |
| F9 | Offline | একবার খোলার পর airplane mode-এও app খুলবে, add আর delete কাজ করবে। |
| F10 | Mobile-first | 360px থেকে 1280px পর্যন্ত কোনো horizontal scroll থাকবে না। Tap target অন্তত 44px। |

**Category:** Food, Transport, Bills, Shopping, Health, Education, Other।

### 1.2 যা থাকবে না (ইচ্ছা করেই বাদ)
Login, backend বা database, cloud sync, edit, budget alert, CSV export, multi-currency, theme toggle, push notification, unit test framework। Video ছোট আর beginner-friendly রাখার জন্য এগুলো বাদ। চাইলে outro-তে "next step" হিসেবে বলা যায়।

---

## 2. Architecture

```
┌──────────── User-এর Phone / Browser ────────────┐
│  Next.js static app (শুধু HTML/CSS/JS file)      │
│   ├─ React UI (form, list, total, chart, filter) │
│   ├─ lib/expenses.js ← হিসাব (total, filter)     │
│   ├─ lib/storage.js  ← localStorage-এ save/load  │
│   └─ sw.js (Service Worker) ← offline cache       │
└──────────────▲───────────────────────────────────┘
               │ HTTPS (PWA-র জন্য বাধ্যতামূলক)
┌──────────────┴─── hosting.com VPS ───────────────┐
│ দুইভাবে চলে, একই app (`out/` folder):             │
│  A) নতুন VPS (viewer-রা): Caddy → /var/www/expense│
│  B) Hablu VPS (আমরা): Traefik → nginx container  │
│     → /srv/expense-tracker/site                  │
│ Server-এ Node.js চলে না, শুধু file serve হয়      │
└──────────────────────────────────────────────────┘
```

**মূল সিদ্ধান্ত আর কারণ:**

| সিদ্ধান্ত | কেন |
|----------|-----|
| **Next.js (App Router) + JavaScript**, `output: 'export'` | Backend নেই, তাই build-এর পর শুধু static file থাকে। VPS-এ Node বা PM2 লাগে না, সবচেয়ে ছোট plan-এই চলে। TypeScript বাদ, কারণ beginner-দের code পড়তে সহজ হবে আর type error-এ demo আটকাবে না। |
| **Tailwind CSS** (create-next-app-এর default) | Agent দ্রুত ভালো UI বানায়, আলাদা CSS file লাগে না। |
| **localStorage** | এক user-এর কয়েক হাজার খরচের জন্য যথেষ্ট, আর code সবচেয়ে সহজ। |
| **Recharts** দিয়ে pie chart | React-এর সবচেয়ে প্রচলিত chart library, মাত্র একটা dependency। |
| **PWA: `app/manifest.js` + হাতে লেখা `public/sw.js`** | Next.js-এর official guide-এর পথ। Serwist বা next-pwa নিলে Next 16-এর Turbopack build-এর সাথে conflict হয়। হাতে লেখা ৩০ লাইনের file-এ কোনো dependency লাগে না। |
| **নতুন VPS-এ Caddy** | HTTPS নিজে থেকেই চালু হয়, পুরো setup একটা script-এ হয়ে যায়। |
| **Hablu VPS-এ nginx container + Traefik** | Hablu VPS-এর port 80/443 আগে থেকেই Traefik-এর। নতুন app-কে শুধু `edge` network-এ যোগ করলেই Traefik নিজে HTTPS certificate দেয়, বাকি service-এ কোনো হাত পড়ে না। |
| **Domain বাধ্যতামূলক** | শুধু IP দিয়ে HTTPS হয় না, তাই PWA install-ও হবে না। |

### 2.1 Folder structure
```
expense-tracker/
├─ docs/SPEC.md                 ← এই file
├─ app/
│  ├─ layout.js                 ← font, metadata, theme-color, SW register
│  ├─ page.js                   ← পুরো app (একটাই page)
│  ├─ manifest.js               ← PWA manifest
│  └─ globals.css
├─ components/
│  ├─ ExpenseForm.js
│  ├─ ExpenseList.js
│  ├─ TotalCard.js
│  ├─ CategoryChart.js
│  ├─ FilterTabs.js
│  └─ RegisterSW.js             ← 'use client', production-এ sw.js register
├─ lib/
│  ├─ expenses.js               ← CATEGORIES, total/filter/byCategory, formatTaka, localDate
│  └─ storage.js                ← load/save (localStorage)
├─ public/
│  ├─ sw.js
│  └─ icons/ icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png (180)
├─ next.config.mjs              ← output: 'export', images: { unoptimized: true }
└─ deploy/                      ← VPS-এ তোলার file (VIDEO-ROADMAP দেখো)
```

### 2.2 Data model
```js
export const CATEGORIES = ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Education', 'Other'];

// একটা খরচ দেখতে এরকম:
// {
//   id: 'a1b2…',            // crypto.randomUUID()
//   amount: 250,            // পূর্ণ সংখ্যা Taka (দশমিক নয়, যাতে যোগফলে ভুল না হয়)
//   category: 'Food',
//   note: 'Lunch',          // '' হতে পারে, max 100
//   date: '2026-12-11',     // LOCAL date (filter-এর জন্য)
//   createdAt: 1765432100000 // Date.now() (sort আর time দেখানোর জন্য)
// }
```
- localStorage key: `expense-tracker:v1`, value হবে খরচের array-র JSON।

### 2.3 Engineering rules (agent এগুলো ভাঙবে না)
1. **Local date, UTC না।** `new Date().toISOString().slice(0,10)` ব্যবহার করা যাবে না। বাংলাদেশ UTC+6, তাই রাত ১২টা থেকে ভোর ৬টার খরচ আগের দিনে চলে যাবে। Local year/month/day দিয়ে `localDate()` helper বানাতে হবে।
2. **localStorage শুধু `useEffect`-এর ভেতরে পড়তে হবে** (build-এর সময় `window` থাকে না)। Load শেষ না হওয়া পর্যন্ত list আর total-এর জায়গায় skeleton দেখাবে, ভুল করে "৳0" না।
3. **Data হারাবে না:** JSON parse fail করলে raw value `expense-tracker:v1:corrupt` key-তে সরিয়ে রাখতে হবে, তারপর খালি list দিয়ে শুরু। Load শেষ হওয়ার আগে কখনো save করা যাবে না।
4. **Taka format:** `formatTaka(n)` ফেরত দেবে `'৳' + n.toLocaleString('en-IN')`, যেমন ৳1,25,000।
5. হিসাবের logic থাকবে `lib/expenses.js`-এ, UI component-এ না।
6. Service worker শুধু production build-এ register হবে (`process.env.NODE_ENV === 'production'`)।
7. প্রতিটা input-এর visible `<label>` থাকবে, button-এ verb-first text (Add Expense, Delete), focus ring দেখা যাবে।
8. UI-তে emoji থাকবে না। Dark theme হবে, একটা accent color (emerald) দিয়ে।

### 2.4 Service worker (হুবহু এটাই ব্যবহার করবে)
```js
// public/sw.js — নতুন version deploy করলে CACHE-এর নাম বদলাও (expense-v2 …)
const CACHE = 'expense-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // Page: আগে network (নতুন version), না পেলে cache (offline)
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
      .catch(() => caches.match('/')));
    return;
  }

  // JS/CSS/icon: আগে cache (_next/static file-এর নাম hashed, তাই নিরাপদ)
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
```

### 2.5 Manifest
`app/manifest.js`: `name: 'Daily Expense Tracker'`, `short_name: 'Expenses'`, `start_url: '/'`, `display: 'standalone'`, `background_color` আর `theme_color` app-এর dark background-এর রঙ, icons 192, 512 আর 512 maskable (`purpose: 'maskable'`)। `layout.js`-এ `appleWebApp: { capable: true, title: 'Expenses' }` আর `viewport.themeColor` থাকবে।

---

## 3. Definition of Done (প্রতি phase-এর শেষে agent check করবে)
- `npm run build` কোনো error ছাড়া শেষ হয়, আর `out/` folder তৈরি হয়।
- `npx serve out` চালিয়ে browser-এ: ৩টা খরচ add করা যায়, refresh দিলেও থাকে, delete কাজ করে, chart আর filter ঠিক দেখায়। রাত ১টার একটা খরচ (system clock বা হাতে বানানো data দিয়ে) **Today**-তেই দেখায়।
- 375px (mobile) width-এ horizontal scroll থাকে না।
- Chrome DevTools → Application: Manifest-এ error নেই, Service Worker "activated", আর Offline tick দিয়ে reload করলেও app খোলে।
