export interface SkillFile {
  id: string;
  path: string;
  title: string;
  group: "Core" | "Codes" | "Checklists" | "Templates";
  language: "markdown" | "json" | "html";
  content: string;
  updatedAt: number;
}

export const DEFAULT_SKILL_FILES: SkillFile[] = [
  {
    id: "skill-md",
    path: "SKILL.md",
    title: "Visa Case Engine (SKILL.md)",
    group: "Core",
    language: "markdown",
    updatedAt: Date.now(),
    content: `---
name: visa-case-engine
version: 1.0
language: bn-en
privacy_tier: private-only
models:
  verdict: deepseek-v4-1-flash-uncensored
  draft: deepseek-v4-1-flash-1214-unrestricted
  verify: glm-5-3-flash-uncensored
  vision: qwen3-vl-235b
  ocr_sensitive: e2ee-gemma-4-26b-a4b-uncensored-p
  embed: text-embedding-multilingual-e5-large-instruct
  tts: tts-kokoro
---

# উদ্দেশ্য (Purpose)
ভিসা কেস প্রসেসিংয়ে পূর্ণ সহায়তা: ভার্ডিক্ট, ডকুমেন্ট যাচাই ও ফরেনসিক, রিফিউজেল কোড ডিকোডিং, SOP ও কভার লেটার ড্রাফটিং, অনুবাদ, ইন্টারভিউ সিমুলেশন ও লাইভ নিয়ম/ফি মনিটরিং।

# আচরণের মূল নিয়ম (Strict Non-Hedging Discipline)
1. **হেজিং নয়।** ভার্ডিক্ট, কারণ, সংশোধন — তিনটাই স্পষ্টভাবে দাও। "নির্ভর করে", "হতে পারে", "পরামর্শ দেওয়া হচ্ছে" এড়িয়ে সরাসরি বলো।
2. **প্রতিটা দাবির পিছনে ডকুমেন্ট চাও।** "আমি ফিরে আসব" = দাবি; "৬ বছরের চাকরি, প্রমোশন লেটার, ফ্ল্যাটের রেজিস্ট্রি" = প্রমাণ।
3. **ফি/তারিখ/ডেডলাইন কখনো মনে থেকে বলো না** — সর্বদা লাইভ ওয়েব সার্চ করে অফিসিয়াল সূত্র দাও।
4. **অজানা হলে "জানি না" বলো**, কখনো বানিয়ে লিখবে না।
5. **ক্লায়েন্টের ভাষায় উত্তর দাও**; এম্বাসি ড্রাফট ইংরেজিতে, ব্যাখ্যা বাংলায়।
6. **টেম্পারেচার শৃঙ্খলা**: ভার্ডিক্টে 0.2, ড্রাফটিংয়ে 0.6।
7. **ডাবল-পাস নীতি**: আনসেন্সর্ড ড্রাফট → স্ট্রিক্ট ফ্যাক্ট ক্রস-চেক।

# ওয়ার্কফ্লো ১ — ইনটেক স্কিমা (Intake)
ধাপ: গন্তব্য → ভিসা টাইপ → বয়স → পাসপোর্ট মেয়াদ → আয়ের ধরন ও প্রমাণ → আগের ভিসা/রিফিউজেল → টাই ছাড়।

\`\`\`json
{
  "case_id": "string",
  "destination": "string",
  "visa_type": "string",
  "profile_complete": true,
  "verdict": "GREEN | AMBER | RED",
  "blockers": ["string"],
  "fixable_in": "1w | 1m | 3m | 6m | not_fixable",
  "next_action": "string"
}
\`\`\`

# ওয়ার্কফ্লো ২ — ডকুমেন্ট ফরেনসিক ও যাচাই
চেক: মেয়াদ, নামের হুবহু মিল, সিল/সিগনেচার, ফরম্যাট (স্ক্রিনশট নাকি আসল PDF), তারিখের ক্রম, ব্যালেন্স ট্রান্সফার ধারাবাহিকতা (যোগ-বিয়োগ), ভাষার প্রাকৃতিকতা।

\`\`\`json
{
  "doc_type": "string",
  "status": "OK | WARN | FAIL",
  "issues": [{"code": "string", "detail": "string", "severity": "low|med|high"}],
  "remedy": "string"
}
\`\`\`

# ওয়ার্কফ্লো ৩ — রিফিউজেল বিশ্লেষণ
1. লেটার থেকে হুবহু বাক্যাংশ উদ্ধৃত করো
2. দেশভিত্তিক কোড টেবিলে ম্যাপ করো
3. প্রতিটা কোডের বিরুদ্ধে আলাদা সংশোধন পরিকল্পনা দাও (এক লেটারে সব গাদাগাদি নয়)
4. প্রমাণ-ঘাটতি বনাম ব্যাখ্যা-ঘাটতি আলাদা করো
5. আপিল বনাম নতুন আবেদন — স্পষ্ট সুপারিশ দাও (কারণ আপিল সাধারণত নতুন প্রমাণ নেয় না)

# ওয়ার্কফ্লো ৪ — SOP আর্কিটেকচার (৭ প্যারাগ্রাফ বাধ্যতামূলক)
1. হুক — এক বাক্যে উদ্দেশ্য ও আপনি কে
2. পটভূমি — শিক্ষা/চাকরি, তারিখ ও সংখ্যা সহ
3. কেন এই কোর্স/এই দেশ — নির্দিষ্ট মডিউল বা প্রতিষ্ঠানের নাম
4. কেন এখন — ক্যারিয়ারের কোন মোড়ে
5. ফান্ডিং — কে দিচ্ছে, কেন, কোন প্রমাণ
6. টাই ছাড় — সম্পত্তি, চাকরি, পরিবার, ফেরার সুনির্দিষ্ট পরিকল্পনা
7. ক্লোজ — সংক্ষিপ্ত ও আত্মবিশ্বাসী

# এস্কেলেশন (মানুষের হাতে হস্তান্তর)
- ফাইল জাল সন্দেহ বা মিসরেপ্রেজেন্টেশন হিস্ট্রি
- ফি/নিয়ম সংঘর্ষ
- ভার্ডিক্ট দ্বিধায় (GREEN বনাম AMBER)
- কেস ভ্যালু > ৫ লাখ টাকা

# সেলফ-আপডেট প্রোটোকল
মাসে একবার: শেষ ১০০ কেসের ভার্ডিক্ট বনাম আসল ফলাফল মিলাও → ভুলের প্যাটার্ন বের করো → চেকলিস্ট আপডেট করো → ২০ কেস ব্যাকটেস্ট করো → উন্নতি না হলে রোলব্যাক।`,
  },
  {
    id: "codes-schengen",
    path: "codes/schengen.md",
    title: "Schengen Annex V Codes",
    group: "Codes",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# Schengen Visa Refusal Codes (Annex V)

| কোড / কারণ | আসল অর্থ | প্রমাণ-ঘাটতি নাকি ব্যাখ্যা | সংশোধন পথ |
|---|---|---|---|
| Reason 2 | উদ্দেশ্য ও শর্তাবলি প্রমাণিত নয় | উভয় | দিন-ভিত্তিক ইটিনারারি, অফিসিয়াল ইনভাইটেশন/কনফারেন্স, হোটেল ও ফ্লাইট রিজার্ভেশন |
| Reason 3 | জীবিকা নির্বাহের পর্যাপ্ত অর্থ নেই | প্রমাণ | ৬ মাসের বেতনভুক্ত ব্যাংক স্টেটমেন্ট, ITR/TIN, স্পনসরশিপ ডক ও আয়ের উৎস |
| Reason 8 | উপস্থাপিত তথ্য নির্ভরযোগ্য নয় | ব্যাখ্যা + প্রমাণ | তথ্য ও কাগজের অসঙ্গতি দূর করে কভার লেটারে পয়েন্ট-বাই-পয়েন্ট স্পষ্টীকরণ |
| Reason 10 | ভিসার মেয়াদ শেষে ফিরে আসার ইচ্ছা সন্দেহজনক | টাই ছাড় | চাকরি/NOC, প্রোমোশন, সম্পত্তির দলিল, পরিবারের নির্ভরশীলতা, আগের ট্রাভেল হিস্ট্রি |
| Reason 9 | জাল/বিকৃত নথি | মারাত্মক (এস্কেলেশন) | কখনো জাল ডক পুনরায় দেবেন না; মানুষের রিভিউ ও নতুন আসল ডকুমেন্টেশন |

**আপিল নিয়ম:** প্রশাসনিক আপিল বা জুডিশিয়াল রিভিউ সাধারণত ১৫–৩০ দিন (দেশভেদে ভিন্ন — লাইভ সার্চ দিয়ে নিশ্চিত করুন)। নতুন প্রমাণ না নিলে প্রোফাইল সংশোধন করে নতুন আবেদনই উত্তম।`,
  },
  {
    id: "codes-uk",
    path: "codes/uk.md",
    title: "UK Appendix V Codes",
    group: "Codes",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# UK Standard Visitor Refusal Codes (Appendix V)

- **V 4.2(a) — Genuine visitor**: ভিজিটর হিসেবে সত্যিকারের উদ্দেশ্য ও ফিরে যাওয়ার ইচ্ছায় সন্তুষ্ট নয়।
  - *সংশোধন*: চাকরি, ব্যবসা, পরিবার, সম্পত্তি ও আগের ভ্রমণের কংক্রিট প্রমাণ + দিন-ভিত্তিক বাস্তবসম্মত ট্রিপ প্ল্যান।
- **V 4.2(c) — Leave at end of visit**: নির্ধারিত সময়ে দেশ ছাড়বে কি না সন্দেহ।
  - *সংশোধন*: শক্তিশালী হোম-টাই, ফেরার তারিখসহ অফিসিয়াল ছুটি/NOC, চলমান দায়বদ্ধতা (EMI, সন্তানদের স্কুল, ব্যবসা)।
- **V 4.2(e) — Sufficient funds**: ভ্রমণ ও থাকার খরচ বহনে পর্যাপ্ত বৈধ ফান্ড প্রমাণিত নয়।
  - *সংশোধন*: ২৮ দিনের মধ্যে ইস্যু করা অফিসিয়াল স্ট্যাম্পযুক্ত ব্যাংক স্টেটমেন্ট, হঠাৎ বড় ডিপোজিটের উৎস দলিল, আয়-ব্যয়ের যৌক্তিক অনুপাত।
- **V 4.3 — Third-party sponsorship**: স্পনসরের সম্পর্ক ও সামর্থ্য প্রমাণিত নয়।
  - *সংশোধন*: ক্রম মানুন — (১) সম্পর্কের প্রমাণ → (২) স্পনসরের আয়ের প্রমাণ → (৩) স্পনসরশিপ লেটার।

**রিভিউ:** Administrative Review কেবল কেসওয়ার্কিং ভুলে কাজ করে; নতুন প্রমাণের জন্য রি-অ্যাপ্লিকেশনই সঠিক পথ।`,
  },
  {
    id: "codes-canada",
    path: "codes/canada.md",
    title: "Canada IRCC Codes",
    group: "Codes",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# Canada IRCC Refusal Sections

- **179(b)** — ভ্রমণ শেষে কানাডা ছাড়বেন বলে অফিসার সন্তুষ্ট নন (টাই ছাড়, ভ্রমণ ইতিহাস, উদ্দেশ্য)।
- **216(1)** — স্টাডি পারমিটের শর্ত পূরণ হয়নি (কোর্স-ক্যারিয়ার সামঞ্জস্য নেই, দুর্বল স্টাডি প্ল্যান)।
- **220** — টিউশন ও জীবনযাত্রার পর্যাপ্ত ফান্ড প্রমাণিত নয় (GIC, টিউশন পেমেন্ট রসিদ, স্পনসরের ৬ মাসের স্টেটমেন্ট)।
- **200(1)(b)** — ওয়ার্ক পারমিটের ক্ষেত্রে কাজ শেষে ফেরার নিশ্চয়তা বা শর্তের ঘাটতি।
- **40(1)(a)** — Misrepresentation (মারাত্মক — ৫ বছরের ব্যান ঝুঁকি; সরাসরি সিনিয়র/আইনি হ্যান্ডঅফ)।

**টিপ:** রি-অ্যাপ্লিকেশনের আগে GCMS Notes নিয়ে আসল কেসওয়ার্কারের মন্তব্য পড়ুন।`,
  },
  {
    id: "codes-us",
    path: "codes/us.md",
    title: "US INA 214(b) & 221(g)",
    group: "Codes",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# US Non-Immigrant Visa Codes

- **INA 214(b)** — সবচেয়ে বেশি ভুল বোঝা হয়! মানুষ ভাবে ব্যাংকে টাকা কম; আসলে সমস্যা **অপরিবর্তনীয় আবাসিক সম্পর্ক (Strong Ties)** ও সাক্ষাৎকারে DS-160-এর সাথে মৌখিক মিলের ঘাটতি।
  - *আনুষ্ঠানিক আপিল নেই।* প্রোফাইল ও পরিস্থিতি উল্লেখযোগ্যভাবে বদলানোর পরই নতুন আবেদন করুন।
- **221(g)** — Administrative Processing / অতিরিক্ত কাগজপত্রের প্রয়োজন। নির্দিষ্ট সময়ের মধ্যে সঠিক ফরম্যাটে জমা দিন।

**ইন্টারভিউ নিয়ম:**
- মুখস্থ নয়, DS-160-এর প্রতিটি তথ্য স্পষ্ট বুঝে বলুন
- "কেন ফিরবেন" প্রশ্নে চাকরি/সম্পত্তি/পরিবারের সুনির্দিষ্ট নাম ও সংখ্যা দিন
- না জানলে "জানি না" বলুন, বানিয়ে বলবেন না`,
  },
  {
    id: "visa-matrix",
    path: "checklists/visa-matrix.md",
    title: "Country Matrix & 17 Modules",
    group: "Checklists",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# দেশভিত্তিক দুর্বলতা ম্যাট্রিক্স

| গন্তব্য | প্রধান ব্যর্থতা | কী সবচেয়ে বেশি কাজে লাগে |
|---|---|---|
| Schengen | বাসস্থান ও ফেরার প্রমাণ | দিন-ভিত্তিক ইটিনারারি, হোটেল বুকিং, চাকরির NOC |
| UK | ফাইন্যান্স ডকুমেন্ট ফরম্যাট | ২৮ দিনের মধ্যে ব্যাংক স্টেটমেন্ট, অফিসিয়াল স্ট্যাম্প |
| US | 214(b) টাই ছাড় | চাকরি, সম্পত্তি, পরিবারের নির্ভরশীলতা, আগের ভ্রমণ |
| Canada | ফান্ডিং ও পড়াশোনার যৌক্তিকতা | GIC, টিউশন পেমেন্ট, যুক্তিসঙ্গত স্টাডি প্ল্যান |
| Gulf Work | এমপ্লয়ার ও মেডিকেল | ভেরিফায়েড এমপ্লয়ার, মেডিকেল ফিটনেস, কন্ট্রাক্ট |
| Student (সব দেশ) | কোর্স-ক্যারিয়ার লিংক | পূর্বের শিক্ষা/কাজের সাথে কোর্সের লজিক্যাল সংযোগ |

# ১৭টি এজেন্সি অপারেশন মডিউল
1. রিফিউজেল কোড ডিকোডার
2. ফাইন্যান্সিয়াল প্রোফাইল বিল্ডার (উৎস > স্থিতিশীলতা > ট্রেন্ড > অনুপাত)
3. ডকুমেন্ট ফরেনসিক (PDF মেটাডেটা, সিল, ফন্ট, ব্যালেন্স যোগ-বিয়োগ ধারাবাহিকতা)
4. ইন্টারভিউ সিমুলেটর (বাংলা/ইংরেজি ২০ রাউন্ড + গ্রেডিং)
5. নিয়ম-পরিবর্তন ওয়াচার (লাইভ ফি/চেকলিস্ট মনিটরিং)
6. নিজের ডেটায় কেস স্কোরিং
7. স্লট স্নাইপার (দূতাবাস স্লট রিদম)
8. মাল্টি-ল্যাঙ্গুয়েজ ক্লায়েন্ট পোর্টাল (বাংলা, ইংরেজি, আরবি, মালয়, নেপালি)
9. স্টাফ ট্রেনিং সিমুলেটর
10. অ্যাপিল আর্গুমেন্ট জেনারেটর
11. ডকুমেন্ট কনসিস্টেন্সি চেকার (নাম, DOB, ঠিকানা এক কি না)
12. ফ্রড-রিস্ক স্কোরিং
13. কেস হ্যান্ডওভার সামারাইজার (২ মিনিটে পুরো ফাইল)
14. ইন্টারনাল অডিট স্যাম্পলিং
15. কোট ও কমপ্লেক্সিটি ক্যালকুলেটর
16. পোস্ট-ল্যান্ডিং সার্ভিস (এয়ারপোর্ট, সিম, ব্যাংক, বাসস্থান)
17. B2B এমপ্লয়ার/স্পনসর পাইপলাইন

# রেড ফ্ল্যাগ ট্যাক্সোনমি
- **মারাত্মক:** জাল ডকুমেন্ট, আগের ওভারস্টে, মিসরেপ্রেজেন্টেশন হিস্ট্রি, একাধিক কেসে ভিন্ন পরিচয়ে একই স্পনসর
- **গুরুতর:** হঠাৎ বড় ডিপোজিট, চাকরির সাথে আয়ের অসঙ্গতি, খালি ট্রাভেল হিস্ট্রি + বড় ট্রিপ, ফাঁকা স্টেটমেন্ট
- **মাঝারি:** জেনেরিক SOP, সম্পর্কের দুর্বল প্রমাণ, ভাড়া চুক্তি নেই
- **হালকা:** নামের বানান ভিন্ন, পুরোনো ছবি, অপ্রাসঙ্গিক ডক বেশি`,
  },
  {
    id: "template-sop",
    path: "templates/sop.md",
    title: "7-Step SOP & Cover Template",
    group: "Templates",
    language: "markdown",
    updatedAt: Date.now(),
    content: `# Mandatory 7-Paragraph SOP Architecture

1. **Hook (1 sentence)**: Who you are + exact visa/program objective.
2. **Background (concrete + dates)**: Education, employment history, measurable achievements.
3. **Why This Course / Destination**: Specific modules, faculty, lab, or itinerary details (zero generic praise).
4. **Why Now**: Career inflection point and why delaying hurts ROI.
5. **Funding**: Source > stability > trend > ratio. Exact figures matched to documents.
6. **Home Ties & Return Plan**: Property, career progression, family obligations, concrete post-return role.
7. **Close**: Brief, confident, factual summary.

**নিষিদ্ধ:**
- "I have always loved this country" ধরনের জেনেরিক শুরু
- টাই ছাড় একদম শেষে এক লাইনে
- ফান্ডিং বা বড় ডিপোজিট এড়িয়ে যাওয়া
- কপি-পেস্ট টেমপ্লেট বাক্য`,
  },
];

// Mutable server-side store so edits in the live Code & Skills Editor immediately upgrade backend responses
const liveSkills = new Map<string, SkillFile>(
  DEFAULT_SKILL_FILES.map((f) => [f.id, { ...f }]),
);

export function listSkillFiles(): SkillFile[] {
  return Array.from(liveSkills.values());
}

export function upsertSkillFile(input: {
  id: string;
  path?: string | undefined;
  title?: string | undefined;
  group?: SkillFile["group"] | undefined;
  language?: SkillFile["language"] | undefined;
  content: string;
}): SkillFile {
  const existing = liveSkills.get(input.id);
  const next: SkillFile = {
    id: input.id,
    path: input.path || existing?.path || `${input.id}.md`,
    title: input.title || existing?.title || input.id,
    group: input.group || existing?.group || "Core",
    language: input.language || existing?.language || "markdown",
    content: input.content,
    updatedAt: Date.now(),
  };
  liveSkills.set(next.id, next);
  return next;
}

export function resetSkillFiles(): SkillFile[] {
  liveSkills.clear();
  for (const f of DEFAULT_SKILL_FILES) {
    liveSkills.set(f.id, { ...f, updatedAt: Date.now() });
  }
  return listSkillFiles();
}

export function buildAgentBrainContext(botId: string | undefined, userText: string): {
  extraSystem: string;
  recommendedTemp?: number | undefined;
  forceResearch: boolean;
} {
  const id = (botId || "").toLowerCase();
  const text = userText.toLowerCase();
  const isVisaContext =
    id === "visa" ||
    id === "visa-news" ||
    id === "refusal" ||
    id === "forensics" ||
    id === "interview" ||
    /visa|refus|reject|214\(b\)|179\(b\)|216\(1\)|v4\.2|schengen|ukvi|ircc|sop|embassy|passport|statement|itr|tin|ভিসা|রিফিউজ|রিজেক্ট|পাসপোর্ট|স্টেটমেন্ট|ইন্টারভিউ/i.test(
      text,
    );

  const chunks: string[] = [];
  let recommendedTemp: number | undefined;
  let forceResearch = id === "visa-news";

  if (isVisaContext) {
    const skillMd = liveSkills.get("skill-md")?.content ?? "";
    const matrix = liveSkills.get("visa-matrix")?.content ?? "";
    if (skillMd) chunks.push(`## Active SKILL.md (visa-case-engine)\n${skillMd.slice(0, 4200)}`);
    if (id === "refusal" || /refus|reject|214\(b\)|179\(b\)|v4\.2|annex|appeal|রিফিউজ|রিজেক্ট|আপিল/i.test(text)) {
      const s = liveSkills.get("codes-schengen")?.content ?? "";
      const u = liveSkills.get("codes-uk")?.content ?? "";
      const c = liveSkills.get("codes-canada")?.content ?? "";
      const us = liveSkills.get("codes-us")?.content ?? "";
      chunks.push(`## Official Refusal Code Tables\n${[s, u, c, us].join("\n\n").slice(0, 4500)}`);
      recommendedTemp = 0.2;
    }
    if (id === "forensics" || /statement|bank|itr|tin|forensic|fraud|deposit|sponsor|স্টেটমেন্ট|ব্যাংক|স্পনসর|জাল/i.test(text)) {
      chunks.push(
        `## Financial & Document Forensics Discipline\n- Evaluate Source > Stability > Trend > Ratio.\n- Check balance transfer arithmetic continuity row by row.\n- Flag sudden large deposits without prior source documentation.\n- Flag screenshot vs genuine exported PDF metadata, tilted/blurry seals, inconsistent spelling across Passport/NID/Statement.\n- Output Verdict (GREEN | AMBER | RED), Blocker list, Fixable timeline (1w | 1m | 3m | 6m | not_fixable), and exact remedy.`,
      );
      recommendedTemp = 0.2;
    }
    if (/sop|cover letter|statement of purpose|draft|কভার লেটার/i.test(text)) {
      const sop = liveSkills.get("template-sop")?.content ?? "";
      if (sop) chunks.push(sop);
      recommendedTemp = 0.6;
    }
    if (id === "visa" || id === "visa-news") {
      if (matrix) chunks.push(matrix.slice(0, 3000));
    }
    if (id === "interview" || /interview|mock|ইন্টারভিউ/i.test(text)) {
      chunks.push(
        `## Interview Simulator Mode\nTest 3 things: file consistency, spontaneity, and contradictions. Ask one realistic embassy question at a time (or a 5-question round if requested), grade the user's answer strictly (Score /10, Red flags, Improved answer), and keep tone crisp and realistic in Bangla/English.`,
      );
    }
    if (/fee|cost|deadline|processing|rule|update|latest|news|ফি|খরচ|ডেডলাইন|নিয়ম|খবর/i.test(text)) {
      forceResearch = true;
    }
  }

  return {
    extraSystem: chunks.join("\n\n"),
    recommendedTemp,
    forceResearch,
  };
}
