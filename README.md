# ResQGrid — বুদ্ধিমান দুর্যোগ মোকাবিলা, সিমুলেশন ও সমন্বয় প্ল্যাটফর্ম

> **Intelligence. Coordination. Resilience.**

[https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black]
[https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white]
[https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js&logoColor=white]
[https://img.shields.io/badge/Database-SQLite%20%2B%20MySQL-003B57?style=for-the-badge&logo=sqlite&logoColor=white]
[https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white]
[https://img.shields.io/badge/PWA-Offline%20Ready-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white]

**ResQGrid** একটি ফুল-স্ট্যাক দুর্যোগ ব্যবস্থাপনা, জরুরি সমন্বয় এবং AI-সহায়িত ডিসিশন সাপোর্ট প্ল্যাটফর্ম, যা ইনস্টলযোগ্য প্রগ্রেসিভ ওয়েব অ্যাপ (PWA) হিসেবে তৈরি। এটি সাধারণ নাগরিক, স্বেচ্ছাসেবক, ত্রাণ সংস্থা এবং দুর্যোগ ব্যবস্থাপনা কর্তৃপক্ষকে একটি একক রিয়েল-টাইম ওয়ার্কস্পেসে যুক্ত করে।

**রিপোজিটরি:** [https://github.com/kamruzzaman78n/ResQGrid](https://github.com/kamruzzaman78n/ResQGrid)

---

## সমস্যা ও সমাধান (Problem Statement & Solution)

প্রাকৃতিক দুর্যোগ ও জরুরি পরিস্থিতিতে সাধারণত **যাচাইহীন তথ্য**, **সংস্থাগুলোর মধ্যে সমন্বয়ের অভাব**, **ত্রাণ বণ্টনে পুনরাবৃত্তি বা অসমতা** এবং **আশ্রয়কেন্দ্রের আগাম পরিকল্পনার ঘাটতি** দেখা দেয়।

**ResQGrid** যেভাবে এই সমস্যাগুলো সমাধান করে:

1. **যাচাইকৃত জিওলোকেশন রিপোর্টিং:** নাগরিকরা লোকেশন কোঅর্ডিনেট ও ছবিসহ ঘটনার রিপোর্ট করতে পারেন, এবং দায়িত্বপ্রাপ্ত কর্তৃপক্ষ পূর্ণ অডিট ট্রেইলসহ তা যাচাই করতে পারেন।
2. **অ্যাটমিক রিসোর্স অ্যালোকেশন:** রিয়েল-টাইম ইনভেন্টরি ও আশ্রয়কেন্দ্র ট্র্যাকিংয়ের মাধ্যমে স্টক শেষ হওয়া বা ডুপ্লিকেট বরাদ্দ রোধ করা হয়।
3. **AI ইন্টেলিজেন্স ও সিমুলেশন:** সার্ভার-সাইড Google Gemini ইন্টিগ্রেশন এবং বিল্ট-ইন Disaster Simulation Lab দুর্যোগের তীব্রতা বিশ্লেষণ, চাহিদা অনুমান এবং আশ্রয়কেন্দ্রের ঘাটতি পূর্বাভাস দেয়।

---

## প্রধান ফিচারসমূহ

- **রোল-ভিত্তিক অ্যাক্সেস কন্ট্রোল (RBAC):** **Super Admin**, **Disaster Authority**, **Relief Organization**, **Volunteer**, এবং **General User**-এর জন্য আলাদা ড্যাশবোর্ড ও অনুমতি।
- **ইন্টারেক্টিভ ডিসাস্টার ম্যাপ:** **Leaflet / OpenStreetMap** এবং **Google Maps**-এর মাধ্যমে ঘটনার অবস্থান, আশ্রয়কেন্দ্র ও হাসপাতালের লাইভ ম্যাপ।
- **ইনসিডেন্ট লাইফসাইকেল ও অডিট ট্রেইল:** নাগরিকের রিপোর্ট থেকে শুরু করে কর্তৃপক্ষের ভেরিফিকেশন এবং স্বয়ংক্রিয় নোটিফিকেশন পর্যন্ত সম্পূর্ণ ওয়ার্কফ্লো।
- **রিসোর্স ও শেল্টার নেটওয়ার্ক:** নেগেটিভ স্টক বা ডুপ্লিকেট অ্যালোকেশন প্রতিরোধী অ্যাটমিক রিসোর্স অনুমোদন ব্যবস্থা।
- **AI ইন্টেলিজেন্স সেন্টার:** `@google/genai` (Gemini API) ব্যবহার করে ইনসিডেন্ট ক্লাসিফিকেশন, সারসংক্ষেপ, চাহিদা অনুমান ও হিস্টোরিক্যাল ট্রেন্ড বিশ্লেষণ।
- **ডিসাস্টার সিমুলেশন ও রিস্ক ল্যাব:** কাল্পনিক দুর্যোগের পরিস্থিতি তৈরি করে আশ্রয়কেন্দ্র ও ত্রাণের ঘাটতি হিসাব করা এবং ফলাফল তুলনা করা।
- **জরুরি ডিরেক্টরি ও প্রাথমিক চিকিৎসা:** জরুরি হটলাইন, রিভিউসহ হাসপাতালের তালিকা, ফার্স্ট-এইড/সারভাইভাল গাইড এবং বাংলা (`bn`) লেবেল সাপোর্ট।
- **অফলাইন-রেডি PWA:** ডেস্কটপ, অ্যান্ড্রয়েড ও iOS-এ ইনস্টলযোগ্য এবং অফলাইন সেফটি গাইড (`public/offline.html`) যুক্ত।

---

## সিস্টেম আর্কিটেকচার

```mermaid
flowchart LR
    Client["React 19 + Tailwind v4 PWA"] -->|REST API / Bearer Auth| Server["Express Server (server.ts)"]
    Server --> Auth["RBAC & Session Auth (server/auth.ts)"]
    Server --> DB["node:sqlite - 19 Tables (server/db.ts)"]
    Server --> AI["Gemini AI Engine (server/ai.ts)"]
    Server --> Sim["Simulation Lab (server/simulation.ts)"]
    DB -.->|Portable DDL| MySQL["MySQL 8.0+ Schema (resqgrid_mysql.sql)"]
```

---

## ব্যবহারকারীর রোল ও দায়িত্ব

| রোল (Role) | প্রধান কাজ ও ক্ষমতা |
| :--- | :--- |
| **Super Admin** | ফার্স্ট-রান বুটস্ট্র্যাপ (`ADMIN_PASSCODE` বা UI থেকে সেটআপ), Disaster Authority ও Relief Organization ভেরিফাই করা, সম্পূর্ণ সিস্টেম তদারকি |
| **Disaster Authority** | ইনসিডেন্ট যাচাই ও আপডেট, সক্রিয় দুর্যোগ ও রিস্ক অ্যাসেসমেন্ট পরিচালনা, আশ্রয়কেন্দ্র ও জরুরি সমন্বয় তদারকি |
| **Relief Organization** | ত্রাণ ইনভেন্টরি পরিচালনা, রিসোর্স রিকোয়েস্ট অনুমোদন ও বরাদ্দ, আশ্রয়কেন্দ্রে সরবরাহ সমন্বয় |
| **Volunteer** | নিজস্ব অ্যাভেইলেবিলিটি প্রোফাইল আপডেট, নির্ধারিত ফিল্ড টাস্ক গ্রহণ ও সম্পন্ন করা |
| **General User** | কোঅর্ডিনেট ও ছবিসহ ইনসিডেন্ট রিপোর্ট, ডিসাস্টার ম্যাপ দেখা, হটলাইন/হাসপাতাল/ফার্স্ট-এইড তথ্য দেখা ও রিভিউ দেওয়া |

---

## টেক স্ট্যাক (Tech Stack)

| স্তর (Layer) | ব্যবহৃত প্রযুক্তি |
| :--- | :--- |
| **ফ্রন্টএন্ড** | React 19, TypeScript, Tailwind CSS v4, Chart.js, Lucide Icons, Motion |
| **ম্যাপ ও PWA** | Leaflet.js, `@vis.gl/react-google-maps`, `vite-plugin-pwa` |
| **ব্যাকএন্ড** | Node.js, Express (`server.ts`), TypeScript (`tsx`) |
| **ডাটাবেস** | `node:sqlite` (`data/resqgrid.db` — ১৯টি নরমালাইজড টেবিল) + পোর্টেবল MySQL 8.0+ স্কিমা (`database/resqgrid_mysql.sql`) |
| **AI ইন্টিগ্রেশন** | `@google/genai` (সার্ভার-সাইড Gemini API) |

---

## মূল API এন্ডপয়েন্টসমূহ

| এন্ডপয়েন্ট গ্রুপ | কাজ |
| :--- | :--- |
| `/api/auth/*` | রেজিস্ট্রেশন, লগইন, প্রোফাইল ও পাসওয়ার্ড পরিবর্তন, ফার্স্ট-রান Super Admin ক্লেইম |
| `/api/admin/*` | Super Admin ওভারভিউ এবং কর্তৃপক্ষ ও ত্রাণ সংস্থার ভেরিফিকেশন |
| `/api/disasters` ও `/api/incidents` | দুর্যোগের তথ্য, জিওলোকেশন ইনসিডেন্ট রিপোর্টিং ও ভেরিফিকেশন |
| `/api/shelters` ও `/api/resources/*` | আশ্রয়কেন্দ্রের ধারণক্ষমতা, ইনভেন্টরি এবং অ্যাটমিক রিসোর্স বরাদ্দ |
| `/api/volunteers/*` | স্বেচ্ছাসেবকের প্রোফাইল ও ফিল্ড টাস্কের অবস্থা আপডেট |
| `/api/simulations` ও `/api/risk-assessments` | ডিসাস্টার সিমুলেশন ল্যাব রান এবং আঞ্চলিক রিস্ক অ্যাসেসমেন্ট |
| `/api/hospitals/reviews` ও `/api/public/overview` | পাবলিক জরুরি তথ্য, হাসপাতালের রিভিউ এবং হেলথ চেক |

---

## স্ক্রিনশট (Screenshots)

> *আপনার রিপোজিটরিতে `screenshots/` ফোল্ডার তৈরি করে ল্যান্ডিং পেজ, ডিসাস্টার ম্যাপ ও AI প্যানেলের ২–৩টি স্ক্রিনশট আপলোড করুন এবং নিচের লাইনগুলো আনকমেন্ট করুন।*

<!--
[screenshots/landing.png]
[screenshots/map.png]
[screenshots/ai-panel.png]
-->

---

## লোকাল সেটআপ ও চালানোর নিয়ম

### ১. রিপোজিটরি ক্লোন করুন

```bash
git clone [https://github.com/kamruzzaman78n/ResQGrid.git](https://github.com/kamruzzaman78n/ResQGrid.git)
cd ResQGrid
```

### ২. ডিপেন্ডেন্সি ইনস্টল করুন

```bash
npm install
```

### ৩. এনভায়রনমেন্ট ভেরিয়েবল কনফিগার করুন

`.env.example` ফাইল অনুসরণ করে রুট ডিরেক্টরিতে একটি `.env` ফাইল তৈরি করুন:

```env
GEMINI_API_KEY="your_gemini_api_key"
VITE_GOOGLE_MAPS_API_KEY="your_google_maps_api_key"
APP_URL="http://localhost:3000"
ADMIN_PASSCODE="" # ঐচ্ছিক: ফাঁকা রাখলে UI-এর First-Run Super Admin Setup ব্যবহার করতে পারবেন
```

### ৪. প্রজেক্ট রান করুন

```bash
# ডেভেলপমেন্ট সার্ভার চালু করুন (পোর্ট 3000)
npm run dev

# প্রোডাকশন বিল্ড এবং স্টার্ট
npm run build
npm start

# TypeScript টাইপ চেক
npm run lint
```

---

## প্রজেক্ট স্ট্রাকচার

```text
├── database/
│   └── resqgrid_mysql.sql       # MySQL 8.0+ স্কিমা (১৯টি টেবিল)
├── docs/
│   └── SETUP_AND_DEPLOYMENT.md  # বিস্তারিত সেটআপ, MySQL ও PWA গাইড
├── public/                      # PWA আইকন ও offline.html
├── server/
│   ├── ai.ts                    # Gemini AI এন্ডপয়েন্ট ও লজিক
│   ├── auth.ts                  # অথেনটিকেশন ও RBAC
│   ├── db.ts                    # SQLite ডাটাবেস ও স্কিমা
│   ├── routes.ts                # REST API রাউটসমূহ
│   ├── simulation.ts            # ডিসাস্টার সিমুলেশন ইঞ্জিন
│   └── zip.ts                   # প্রজেক্ট এক্সপোর্ট হেল্পার
├── src/
│   ├── components/              # ড্যাশবোর্ড, ম্যাপ, AI, সিমুলেশন ও UI প্যানেল
│   ├── data/                    # জরুরি ডিরেক্টরি ও ফার্স্ট-এইড ডেটাসেট
│   └── lib/                     # API ক্লায়েন্ট, লোকেশন ও বাংলা লেবেল ইউটিলিটি
└── server.ts                    # Express সার্ভার এন্ট্রি পয়েন্ট
```

---

## বিস্তারিত ডকুমেন্টেশন

MySQL/XAMPP মাইগ্রেশন ধাপ, PWA ইনস্টলেশন নির্দেশিকা (Windows, macOS, Android, iOS) এবং পূর্ণ ভেরিফিকেশন চেকলিস্টের জন্য দেখুন: [SETUP_AND_DEPLOYMENT.md](docs/SETUP_AND_DEPLOYMENT.md)।

---

## ডেভেলপার ও লাইসেন্স

- **ডেভেলপার:** MD. KAMRUZZAMAN
- **বিশ্ববিদ্যালয়:** Bangladesh Army University of Science and Technology (BAUST)
- **GitHub:** [@kamruzzaman78n](https://github.com/kamruzzaman78n)
- **রিপোজিটরি:** [kamruzzaman78n/ResQGrid](https://github.com/kamruzzaman78n/ResQGrid)
- **লাইসেন্স:** এই প্রজেক্টটি ওপেন-সোর্স এবং [MIT License](LICENSE)-এর অধীনে প্রকাশিত।
