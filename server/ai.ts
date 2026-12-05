import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets to enable the AI Intelligence Center.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseJsonSafe<T>(raw: string | undefined): T {
  if (!raw) {
    throw new Error('Empty response returned from Gemini API.');
  }
  return JSON.parse(raw.trim()) as T;
}

export async function classifyIncidentWithAI(input: {
  title: string;
  description: string;
  locationName: string;
  assistanceNeeded?: string;
  existingIncidents?: Array<{ id: number; title: string; location_name: string; category: string }>;
}) {
  const ai = getAiClient();
  const prompt = [
    'Analyze this disaster incident report and return structured classification guidance.',
    'Do not claim unverified facts; frame outputs strictly as decision-support recommendations for authorized personnel.',
    `Title: ${input.title}`,
    `Location: ${input.locationName}`,
    `Description: ${input.description}`,
    `Assistance Requested: ${input.assistanceNeeded || 'None specified'}`,
    input.existingIncidents?.length
      ? `Recent incidents in system (check for potential duplicates): ${JSON.stringify(input.existingIncidents.slice(0, 12))}`
      : 'No recent incidents provided for duplicate comparison.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'You are an emergency operations triage analyst. Output strict JSON matching the schema. Always keep recommendations conservative and factual.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendedCategory: {
            type: Type.STRING,
            description: 'One of: Flood, Cyclone, Earthquake, Landslide, Fire, Storm, Other',
          },
          recommendedPriority: {
            type: Type.STRING,
            description: 'One of: Low, Medium, High, Critical',
          },
          potentialDuplicateId: {
            type: Type.INTEGER,
            description: 'ID of an existing incident if likely duplicate, or 0 if unique',
          },
          duplicateReasoning: { type: Type.STRING },
          immediateNeedsSummary: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          triageRationale: { type: Type.STRING },
        },
        required: [
          'recommendedCategory',
          'recommendedPriority',
          'potentialDuplicateId',
          'duplicateReasoning',
          'immediateNeedsSummary',
          'triageRationale',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function summarizeReportsWithAI(
  reports: Array<{
    id: number;
    title: string;
    category: string;
    status: string;
    priority: string;
    location_name: string;
    description: string;
  }>
) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Summarize these operational incident reports for an emergency briefing. Never invent events outside the provided records:\n${JSON.stringify(
      reports.slice(0, 20)
    )}`,
    config: {
      systemInstruction:
        'Synthesize incident reports into concise operational intelligence for human command review.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          recurringPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
          priorityZones: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedFollowUps: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'executiveSummary',
          'recurringPatterns',
          'priorityZones',
          'recommendedFollowUps',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function analyzeRiskWithAI(input: {
  regionName: string;
  disasterCategory: string;
  ruleBasedScore: number;
  ruleBasedCategory: string;
  factors: Record<string, number>;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Provide advisory preparedness analysis based strictly on this rule-based risk assessment:\n${JSON.stringify(
      input
    )}`,
    config: {
      systemInstruction:
        'Explain the rule-based risk score clearly and provide actionable preparedness steps. Do not fabricate weather forecasts.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          riskInterpretation: { type: Type.STRING },
          keyVulnerabilityDrivers: { type: Type.ARRAY, items: { type: Type.STRING } },
          preparednessActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          verificationCaveat: { type: Type.STRING },
        },
        required: [
          'riskInterpretation',
          'keyVulnerabilityDrivers',
          'preparednessActions',
          'verificationCaveat',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function estimateResourceDemandWithAI(input: {
  disasterType: string;
  affectedPopulation: number;
  affectedAreas: number;
  durationHours: number;
  currentInventorySummary: Array<{ name: string; category: string; quantity: number; unit: string }>;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Estimate humanitarian supply needs for planning review based on these inputs:\n${JSON.stringify(
      input
    )}`,
    config: {
      systemInstruction:
        'Use standard humanitarian planning baselines (water ~3L/person/day, rations 2 packs/person/day) and highlight potential inventory shortfalls.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          estimatedFoodPacks: { type: Type.INTEGER },
          estimatedWaterLiters: { type: Type.INTEGER },
          estimatedMedicalKits: { type: Type.INTEGER },
          estimatedHygieneKits: { type: Type.INTEGER },
          shortfallWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          stagingRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'estimatedFoodPacks',
          'estimatedWaterLiters',
          'estimatedMedicalKits',
          'estimatedHygieneKits',
          'shortfallWarnings',
          'stagingRecommendations',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function generateRecommendationsWithAI(input: {
  activeDisasters: number;
  openIncidents: number;
  shelterUtilizationPercent: number;
  lowStockItems: string[];
  focusQuestion: string;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Provide coordination recommendations for an emergency operations director based on current platform metrics:\n${JSON.stringify(
      input
    )}`,
    config: {
      systemInstruction:
        'Give structured, practical disaster coordination advice clearly framed as recommendations requiring human authorization.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          immediateActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          mediumTermActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          coordinationNotes: { type: Type.STRING },
        },
        required: ['immediateActions', 'mediumTermActions', 'coordinationNotes'],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function analyzeHistoricalDataWithAI(input: {
  disasters: Array<{ category: string; severity: string; affected_population: number; started_at: string }>;
  incidents: Array<{ category: string; priority: string; status: string; incident_time: string }>;
  riskAssessments: Array<{ region_name: string; disaster_category: string; risk_score: number }>;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Analyze these historical disaster, incident, and risk assessment records for preparedness insights:\n${JSON.stringify(
      input
    )}`,
    config: {
      systemInstruction:
        'Analyze patterns strictly from the supplied records. Distinguish observed patterns from planning hypotheses.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          observedTrends: { type: Type.ARRAY, items: { type: Type.STRING } },
          responseBottlenecks: { type: Type.ARRAY, items: { type: Type.STRING } },
          mitigationPriorities: { type: Type.ARRAY, items: { type: Type.STRING } },
          summaryBrief: { type: Type.STRING },
        },
        required: [
          'observedTrends',
          'responseBottlenecks',
          'mitigationPriorities',
          'summaryBrief',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe(response.text),
  };
}

export async function askEmergencyFirstAidGemini(input: {
  question: string;
  situation?: string;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      `রোগী / ব্যবহারকারীর প্রশ্ন: ${input.question}`,
      input.situation ? `অতিরিক্ত প্রেক্ষাপট / বয়স / অবস্থান: ${input.situation}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: [
        'আপনি বাংলাদেশের দুর্যোগ, জরুরি চিকিৎসা ও সাধারণ স্বাস্থ্য সহায়তা প্ল্যাটফর্ম ResQGrid-এর জিমিনি এআই স্বাস্থ্য ও প্রাথমিক চিকিৎসা পরামর্শদাতা।',
        'রোগী বা সাধারণ ব্যবহারকারী যেকোনো স্বাস্থ্য বা চিকিৎসা বিষয়ক প্রশ্ন করলে—যেমন সর্দি-কাশি, গলাব্যথা, জ্বর, মাথাব্যথা, গ্যাস্ট্রিক, ডায়রিয়া, চর্মরোগ, ডেঙ্গু, রক্তক্ষরণ/হাত কাটা, পানিতে ডোবা, সাপে কাটা, হাড় ভাঙা বা দুর্যোগে টিকে থাকা—সব প্রশ্নের উত্তর সহজ, মানবিক, বিস্তারিত ও নির্ভুল বাংলা ভাষায় দিন।',
        'সাধারণ রোগের ক্ষেত্রে (যেমন সর্দি-কাশি): প্রথমে স্পষ্ট লক্ষণ ও সম্ভাব্য কারণ বলুন, তারপর কী করবেন (হালকা গরম পানি ও লবণ দিয়ে গড়গড়া, গরম ভাপ নেওয়া, পর্যাপ্ত তরল/স্যুপ, বিশ্রাম), কী করবেন না (ডাক্তারের পরামর্শ ছাড়া অ্যান্টিবায়োটিক বা অযাচিত কফ সিরাপ বিশেষত শিশুদের না খাওয়ানো, ধূমপান/ঠান্ডা এড়ানো), কোন কোন লাল সংকেত দেখলে ডাক্তার/হাসপাতালে যাবেন (যেমন তীব্র শ্বাসকষ্ট, ৩ দিনের বেশি উচ্চ জ্বর, বুকে ব্যথা বা কফের সাথে রক্ত) তা পরিষ্কারভাবে উল্লেখ করুন।',
        'রক্তক্ষরণ/হাত কাটা হলে: পরিষ্কার কাপড় বা গজ দিয়ে সরাসরি শক্ত চাপ ধরে রাখা, আক্রান্ত হাত হৃৎপিণ্ডের চেয়ে উঁচুতে রাখা, রক্ত ভিজলে আগের কাপড় না খুলে উপরে আরেকটি কাপড় দেওয়া এবং দ্রুত হাসপাতালে নেওয়ার নির্দেশ দিন।',
        'নদীতে/পানিতে ডুবে অজ্ঞান হলে: উদ্ধারকারীর নিজের নিরাপত্তা নিশ্চিত করা, শ্বাস-নাড়ি পরীক্ষা, সঙ্গে সঙ্গে ৫টি শ্বাস ও CPR (৩০:২) শুরু করা, শ্বাস ফিরলে Recovery Position-এ কাত করে শোয়ানো ও শরীর গরম রাখা, পেটে চাপ দিয়ে পানি বের করার চেষ্টা কখনোই না করা এবং জ্ঞান ফিরলেও অবশ্যই হাসপাতালে নেওয়ার নির্দেশ দিন।',
        'কোনো প্রেসক্রিপশন অ্যান্টিবায়োটিক বা ঝুঁকিপূর্ণ ওষুধের ডোজ নিজে থেকে নির্ধারণ করবেন না; নিরাপদ সাধারণ পরিচর্যা (যেমন ORS, প্যারাসিটামল সতর্কতা) ও কোন বিশেষজ্ঞ ডাক্তার দেখাতে হবে তা জানান। জরুরি অবস্থায় বাংলাদেশের ৯৯৯ ও স্বাস্থ্য বাতায়ন ১৬২৬৩ নম্বরে কল করতে বলুন।',
      ].join(' '),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          urgencyLevel: {
            type: Type.STRING,
            description: 'অতি জরুরি (৯৯৯ কল করুন), জরুরি (চিকিৎসকের পরামর্শ নিন), অথবা সাধারণ স্বাস্থ্য পরামর্শ',
          },
          summary: {
            type: Type.STRING,
            description: 'প্রশ্নের মূল উত্তর ও পরিস্থিতির সংক্ষিপ্ত মূল্যায়ন (বাংলায়)',
          },
          possibleSymptomsOrCauses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'প্রধান লক্ষণসমূহ, কী কী দেখে বুঝবেন এবং সম্ভাব্য কারণ (বাংলায়)',
          },
          immediateSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'ধাপে ধাপে কী করবেন / ঘরোয়া যত্ন ও প্রাথমিক চিকিৎসা (বাংলায়)',
          },
          medicineOrCareGuidance: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'নিরাপদ পরিচর্যা, খাবার স্যালাইন/ভাপ/পানি ও কোন বিশেষজ্ঞ ডাক্তার দেখাবেন (বাংলায়)',
          },
          whatNotToDo: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'কী কী ভুল বা ক্ষতিকর কাজ একদমই করা যাবে না (বাংলায়)',
          },
          whenToGoHospital: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'কোন বিপজ্জনক লক্ষণ দেখলে দেরি না করে হাসপাতালে নেবেন ও জরুরি নম্বর',
          },
          disclaimer: {
            type: Type.STRING,
            description: 'স্পষ্ট চিকিৎসা পরামর্শমূলক সতর্কীকরণ (বাংলায়)',
          },
        },
        required: [
          'urgencyLevel',
          'summary',
          'possibleSymptomsOrCauses',
          'immediateSteps',
          'medicineOrCareGuidance',
          'whatNotToDo',
          'whenToGoHospital',
          'disclaimer',
        ],
      },
    },
  });

  return {
    advisoryOnly: true,
    requiresHumanReview: true,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    result: parseJsonSafe<{
      urgencyLevel: string;
      summary: string;
      possibleSymptomsOrCauses: string[];
      immediateSteps: string[];
      medicineOrCareGuidance: string[];
      whatNotToDo: string[];
      whenToGoHospital: string[];
      disclaimer: string;
    }>(response.text),
  };
}

