import { TIME_SLOTS } from '../data/seedCatalog';
import { getLocalDateString } from './validation';

export type VoiceMode = 'hi' | 'en' | 'hinglish';

export interface VoiceParseResult {
  transcript: string;
  categoryId: string | null;
  categoryLabel: string | null;
  date: string | null;
  dateLabel: string | null;
  timeSlot: string | null;
  notes: string;
  matchedKeywords: string[];
}

interface KeywordRule {
  categoryId: string;
  label: string;
  keywords: string[];
}

const CATEGORY_KEYWORD_RULES: KeywordRule[] = [
  {
    categoryId: 'fan-repair',
    label: 'Fan Repair',
    keywords: [
      'pankha', 'pankhe', 'fan', 'ceiling fan', 'exhaust fan', 'table fan', 'capacitor', 'regulator',
      'पंखा', 'पंखे', 'फैन', 'सीलिंग फैन',
    ],
  },
  {
    categoryId: 'ac-repair',
    label: 'AC Repair',
    keywords: [
      'ac', 'a.c', 'air conditioner', 'split ac', 'window ac', 'cooling', 'gas refill', 'thanda', 'ac service',
      'एसी', 'ऐसी', 'एयर कंडीशनर', 'कूलिंग', 'गैस',
    ],
  },
  {
    categoryId: 'plumber',
    label: 'Plumber',
    keywords: [
      'plumber', 'plumbing', 'nal', 'pipe', 'leak', 'leakage', 'tap', 'sink', 'toilet', 'drain', 'pani', 'tank', 'tanki', 'motor',
      'प्लंबर', 'नल', 'पाइप', 'लीक', 'लीकेज', 'पानी', 'टंकी', 'सिंक', 'टॉयलेट', 'बाथरूम लीक',
    ],
  },
  {
    categoryId: 'electrician',
    label: 'Electrician',
    keywords: [
      'electrician', 'bijli', 'light', 'switch', 'socket', 'mcb', 'short circuit', 'wire', 'wiring', 'inverter', 'bulb', 'power cut', 'fuse',
      'इलेक्ट्रीशियन', 'बिजली', 'लाइट', 'स्विच', 'तार', 'वायरिंग', 'शॉर्ट सर्किट', 'इनवर्टर', 'फ्यूज',
    ],
  },
  {
    categoryId: 'carpenter',
    label: 'Carpenter',
    keywords: [
      'carpenter', 'carpentry', 'lakdi', 'wood', 'door', 'darwaza', 'darwaja', 'lock', 'tala', 'chabi', 'hinge', 'cupboard', 'almari', 'furniture', 'bed', 'chair', 'table',
      'बढ़ई', 'कारपेंटर', 'लकड़ी', 'दरवाजा', 'दरवाज़ा', 'ताला', 'अलमारी', 'फर्नीचर', 'कुर्सी',
    ],
  },
  {
    categoryId: 'appliance-repair',
    label: 'Appliance Repair',
    keywords: [
      'fridge', 'refrigerator', 'washing machine', 'microwave', 'geyser', 'heater', 'gas stove', 'chimney', 'tv', 'appliance',
      'फ्रिज', 'रेफ्रिजरेटर', 'वाशिंग मशीन', 'गीजर', 'गीज़र', 'हीटर', 'चिमनी', 'माइक्रोवेव',
    ],
  },
  {
    categoryId: 'water-purifier-service',
    label: 'Water Purifier Service',
    keywords: ['ro', 'water purifier', 'aquaguard', 'kent', 'filter', 'आरओ', 'वाटर प्यूरीफायर', 'फिल्टर'],
  },
  {
    categoryId: 'home-cleaning',
    label: 'Home Cleaning',
    keywords: [
      'safai', 'clean', 'cleaning', 'bathroom clean', 'kitchen clean', 'sofa clean', 'ghar ki safai', 'maid',
      'सफाई', 'सफ़ाई', 'क्लीनिंग', 'बाथरूम सफाई', 'किचन सफाई', 'सोफा सफाई',
    ],
  },
  {
    categoryId: 'dusting-deep-cleaning',
    label: 'Deep Cleaning',
    keywords: ['deep clean', 'deep cleaning', 'full house clean', 'डीप क्लीनिंग', 'पूरी सफाई'],
  },
  {
    categoryId: 'pest-control',
    label: 'Pest Control',
    keywords: ['pest', 'cockroach', 'termite', 'deemak', 'keede', 'mosquito', 'machhar', 'पेस्ट कंट्रोल', 'कॉकरोच', 'दीमक', 'कीड़े'],
  },
  {
    categoryId: 'painting',
    label: 'Painting',
    keywords: ['paint', 'painting', 'painter', 'rang', 'putty', 'wall', 'diwar', 'पेंटिंग', 'पेंट', 'रंग', 'दीवार', 'पुट्टी'],
  },
  {
    categoryId: 'home-repair',
    label: 'Home Repair',
    keywords: ['drill', 'curtain', 'shelf', 'home repair', 'handyman', 'general repair', 'मरम्मत', 'ड्रिल', 'पर्दा'],
  },
  {
    categoryId: 'mens-salon',
    label: "Men's Salon",
    keywords: ['men salon', 'haircut', 'baal', 'bal', 'cutting', 'shave', 'shaving', 'beard', 'dadhi', 'बाल कटवाने', 'दाढ़ी', 'सैलून', 'हेयरकट'],
  },
  {
    categoryId: 'mens-massage',
    label: "Men's Massage",
    keywords: ['men massage', 'malish', 'head massage', 'body massage', 'मालिश', 'मसाज'],
  },
  {
    categoryId: 'womens-salon',
    label: "Women's Salon",
    keywords: ['women salon', 'wax', 'waxing', 'threading', 'eyebrow', 'parlour', 'parlor', 'वैक्सिंग', 'थ्रेडिंग', 'पार्लर'],
  },
  {
    categoryId: 'womens-facial',
    label: 'Facial & Skin Care',
    keywords: ['facial', 'cleanup', 'skin care', 'glow', 'फेशियल', 'क्लीनअप', 'स्किन केयर'],
  },
  {
    categoryId: 'womens-massage',
    label: "Women's Massage",
    keywords: ['women massage', 'ladies massage', 'spa', 'महिला मसाज', 'स्पा'],
  },
  {
    categoryId: 'manicure-pedicure',
    label: 'Manicure & Pedicure',
    keywords: ['manicure', 'pedicure', 'nails', 'मेनीक्योर', 'पेडीक्योर', 'नाखून'],
  },
  {
    categoryId: 'makeup-bridal',
    label: 'Makeup & Bridal',
    keywords: ['makeup', 'bridal', 'mehandi', 'mehndi', 'dulhan', 'मेकअप', 'दुल्हन', 'मेहंदी'],
  },
];

function addDaysToDate(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return getLocalDateString(dt);
}

export function parseVoiceServiceQuery(rawTranscript: string): VoiceParseResult {
  const transcript = rawTranscript.trim();
  const normalized = transcript.toLowerCase();

  let bestCategory: KeywordRule | null = null;
  let bestScore = 0;
  const matchedKeywords: string[] = [];

  for (const rule of CATEGORY_KEYWORD_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        score += kw.includes(' ') ? 3 : 2;
        matchedKeywords.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule;
    }
  }

  let date: string | null = null;
  let dateLabel: string | null = null;

  if (/\b(parso|parson|day after tomorrow)\b/i.test(normalized) || normalized.includes('परसों')) {
    date = addDaysToDate(2);
    dateLabel = 'Day After Tomorrow';
  } else if (/\b(kal|tomorrow)\b/i.test(normalized) || normalized.includes('कल')) {
    date = addDaysToDate(1);
    dateLabel = 'Tomorrow';
  } else if (/\b(aaj|today|abhi|turant|now)\b/i.test(normalized) || normalized.includes('आज') || normalized.includes('अभी')) {
    date = addDaysToDate(0);
    dateLabel = 'Today';
  }

  let timeSlot: string | null = null;
  if (/(jaldi subah|early morning|8 baje|8 am|9 baje|9 am)/i.test(normalized) || normalized.includes('जल्दी सुबह')) {
    timeSlot = TIME_SLOTS[0]; // 08:00 AM - 10:00 AM
  } else if (/\b(subah|morning|savere|10 baje|11 baje)\b/i.test(normalized) || normalized.includes('सुबह')) {
    timeSlot = TIME_SLOTS[1]; // 10:00 AM - 12:00 PM
  } else if (/\b(dopahar|afternoon|12 baje|1 baje|2 baje|3 baje)\b/i.test(normalized) || normalized.includes('दोपहर')) {
    timeSlot = normalized.includes('2') || normalized.includes('3') ? TIME_SLOTS[3] : TIME_SLOTS[2];
  } else if (/\b(shaam|sham|evening|4 baje|5 baje)\b/i.test(normalized) || normalized.includes('शाम')) {
    timeSlot = TIME_SLOTS[4]; // 04:00 PM - 06:00 PM
  } else if (/\b(raat|night|6 baje|7 baje|8 pm)\b/i.test(normalized) || normalized.includes('रात')) {
    timeSlot = TIME_SLOTS[5]; // 06:00 PM - 08:00 PM
  }

  return {
    transcript,
    categoryId: bestCategory?.categoryId || null,
    categoryLabel: bestCategory?.label || null,
    date,
    dateLabel,
    timeSlot,
    notes: transcript,
    matchedKeywords: Array.from(new Set(matchedKeywords)),
  };
}
