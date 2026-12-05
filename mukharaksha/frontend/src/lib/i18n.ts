export type Lang = 'en' | 'kn' | 'hi';

export interface VoicePrompts {
  step1Camera: string;
  step2Trismus: string;
  step2PeakStart: string;
  step2Complete: string;
  step4Referral: string;
  step5Inhale: string;
  step5Hold: string;
  step5Exhale: string;
  step5Done: string;
}

export interface CopyBundle {
  appName: string;
  tagline: string;
  disclaimerBanner: string;
  privacyBadge: string;
  ashaMode: string;
  selfMode: string;
  offlineReady: string;
  voiceOn: string;
  voiceMuted: string;
  steps: string[];
  consentTitle: string;
  consentBody: string;
  consentCheck: string;
  consentStart: string;
  speakLabel: string;
  surveyTitle: string;
  qAge: string;
  qTobaccoYrs: string;
  qUlcer14d: string;
  qSpicyBurn: string;
  qMouthDiff: string;
  yes: string;
  no: string;
  nextStep: string;
  prevStep: string;
  oralSiteLabel: string;
  quitlineCta: string;
  voice: VoicePrompts;
}

export const TRANSLATIONS: Record<Lang, CopyBundle> = {
  en: {
    appName: 'MukhaRaksha',
    tagline: 'Privacy-First Oral Pre-Cancer, Trismus & Tobacco Triage',
    disclaimerBanner:
      'PRE-SCREENING & RISK TRIAGE ONLY — Not a clinical cancer diagnosis. Always confirm with a Dental / ENT doctor.',
    privacyBadge: 'Privacy Shield Active: Face Blurred & Zero Disk Storage',
    ashaMode: 'ASHA / Camp Mode',
    selfMode: 'Self-Check Mode',
    offlineReady: 'Offline Edge Ready',
    voiceOn: 'Voice Guide ON',
    voiceMuted: 'Voice Muted',
    steps: [
      '1. Capture & Survey',
      '2. Trismus Check',
      '3. AI Triage & Filter',
      '4. PHC Referral & QR',
      '5. Quit Coach',
    ],
    consentTitle: 'Informed Consent & Privacy Guarantee',
    consentBody:
      'Your face outside the mouth region is blurred on this device before analysis, EXIF metadata is stripped, and zero images or personal details (name/Aadhaar/phone) are stored on any server. Results are for early risk triage only.',
    consentCheck:
      'I understand this is a pre-screening triage tool (not a medical diagnosis) and consent to on-device image processing.',
    consentStart: 'Begin Privacy-Protected Screening',
    speakLabel: 'Listen',
    surveyTitle: '5-Question Habit & Symptom Check',
    qAge: 'Age (years)',
    qTobaccoYrs: 'Years of gutkha / khaini / areca-nut / bidi use',
    qUlcer14d: 'Non-healing mouth ulcer or patch lasting > 14 days?',
    qSpicyBurn: 'Burning sensation in the mouth with spicy food?',
    qMouthDiff: 'Difficulty opening your mouth wide (jaw stiffness)?',
    yes: 'Yes',
    no: 'No',
    nextStep: 'Continue',
    prevStep: 'Back',
    oralSiteLabel: 'Tap Where the Spot / Ulcer Is Located',
    quitlineCta: 'Call National Tobacco Quitline (1800-11-2356)',
    voice: {
      step1Camera:
        'Step 1. Answer the five short questions, then hold the phone steady with flash on to capture the inside of your cheek, tongue, or lip.',
      step2Trismus:
        'Step 2. Look straight at the camera and open your mouth as wide as you can for 3 seconds to check for jaw stiffness.',
      step2PeakStart: 'Open your mouth wide now and hold for 3 seconds.',
      step2Complete: 'Mouth opening measurement captured. Tap Run AI Clinical Triage to continue.',
      step4Referral:
        'Step 4. You can download your anonymized referral PDF with a scannable doctor QR code, or find your nearest free Government PHC on the map.',
      step5Inhale: 'Inhale slowly through your nose.',
      step5Hold: 'Hold your breath gently.',
      step5Exhale: 'Exhale slowly through your mouth.',
      step5Done: 'Craving wave passed. Great job staying tobacco-free!',
    },
  },
  kn: {
    appName: 'ಮುಖರಕ್ಷಾ (MukhaRaksha)',
    tagline: 'ಗೌಪ್ಯತೆ-ಮೊದಲ ಬಾಯಿ ಪೂರ್ವ-ಕ್ಯಾನ್ಸರ್ ಮತ್ತು ಟ್ರಿಸ್ಮಸ್ ತಪಾಸಣೆ',
    disclaimerBanner:
      'ಪೂರ್ವ-ತಪಾಸಣೆ ಮಾತ್ರ — ಇದು ವೈದ್ಯಕೀಯ ಕ್ಯಾನ್ಸರ್ ರೋಗನಿರ್ಣಯವಲ್ಲ. ದಯವಿಟ್ಟು ದಂತ ಅಥವಾ ENT ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಿ.',
    privacyBadge: 'ಗೌಪ್ಯತೆ ರಕ್ಷಣೆ: ಮುಖ ಮಸುಕಾಗಿದೆ ಮತ್ತು ಸರ್ವರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ',
    ashaMode: 'ಆಶಾ / ಶಿಬಿರ ಮೋಡ್',
    selfMode: 'ಸ್ವಯಂ ತಪಾಸಣೆ',
    offlineReady: 'ಆಫ್‌ಲೈನ್ ಸಿದ್ಧ',
    voiceOn: 'ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ ಆನ್',
    voiceMuted: 'ಧ್ವನಿ ಮ್ಯೂಟ್',
    steps: [
      '1. ಫೋಟೋ ಮತ್ತು ಸಮೀಕ್ಷೆ',
      '2. ಬಾಯಿ ತೆರೆಯುವಿಕೆ',
      '3. AI ವಿಶ್ಲೇಷಣೆ',
      '4. PHC ಉಲ್ಲೇಖ & QR',
      '5. ತಂಬಾಕು ತ್ಯಜಿಸಿ',
    ],
    consentTitle: 'ಮಾಹಿತಿ ಸಮ್ಮತಿ ಮತ್ತು ಗೌಪ್ಯತೆ ಭರವಸೆ',
    consentBody:
      'ಬಾಯಿಯ ಹೊರಗಿನ ನಿಮ್ಮ ಮುಖವನ್ನು ಈ ಸಾಧನದಲ್ಲೇ ಮಸುಕುಗೊಳಿಸಲಾಗುತ್ತದೆ. ಯಾವುದೇ ಫೋಟೋ, ಹೆಸರು ಅಥವಾ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಸರ್ವರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ. ಇದು ಆರಂಭಿಕ ಅಪಾಯದ ತಪಾಸಣೆ ಮಾತ್ರ.',
    consentCheck:
      'ಇದು ಪೂರ್ವ-ತಪಾಸಣೆ ಸಾಧನವಾಗಿದೆ (ರೋಗನಿರ್ಣಯವಲ್ಲ) ಎಂದು ನಾನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ ಮತ್ತು ಸಮ್ಮತಿಸುತ್ತೇನೆ.',
    consentStart: 'ಸುರಕ್ಷಿತ ತಪಾಸಣೆ ಪ್ರಾರಂಭಿಸಿ',
    speakLabel: 'ಕೇಳಿ',
    surveyTitle: '5-ಪ್ರಶ್ನೆಗಳ ಅಭ್ಯಾಸ ಮತ್ತು ಲಕ್ಷಣ ತಪಾಸಣೆ',
    qAge: 'ವಯಸ್ಸು (ವರ್ಷಗಳು)',
    qTobaccoYrs: 'ಗುಟ್ಕಾ / ಖೈನಿ / ಅಡಿಕೆ / ಬೀಡಿ ಬಳಕೆಯ ವರ್ಷಗಳು',
    qUlcer14d: '14 ದಿನಗಳಿಗಿಂತ ಹೆಚ್ಚು ಕಾಲ ವಾಸಿಯಾಗದ ಬಾಯಿ ಹುಣ್ಣು ಇದೆಯೇ?',
    qSpicyBurn: 'ಖಾರದ ಆಹಾರ ತಿಂದಾಗ ಬಾಯಿಯಲ್ಲಿ ಉರಿ ಅನುಭವವಾಗುತ್ತದೆಯೇ?',
    qMouthDiff: 'ಬಾಯಿಯನ್ನು ಅಗಲವಾಗಿ ತೆರೆಯಲು ಕಷ್ಟವಾಗುತ್ತದೆಯೇ?',
    yes: 'ಹೌದು',
    no: 'ಇಲ್ಲ',
    nextStep: 'ಮುಂದುವರಿಸಿ',
    prevStep: 'ಹಿಂದೆ',
    oralSiteLabel: 'ಬಾಯಿಯಲ್ಲಿ ಹುಣ್ಣು ಅಥವಾ ಕಲೆ ಇರುವ ಜಾಗವನ್ನು ಆರಿಸಿ',
    quitlineCta: 'ರಾಷ್ಟ್ರೀಯ ತಂಬಾಕು ತ್ಯಜಿಸುವ ಸಹಾಯವಾಣಿ (1800-11-2356)',
    voice: {
      step1Camera:
        'ಹಂತ 1. ಐದು ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ, ನಂತರ ಫ್ಲ್ಯಾಶ್ ಆನ್ ಮಾಡಿ ನಿಮ್ಮ ಕೆನ್ನೆಯ ಒಳಭಾಗ ಅಥವಾ ನಾಲಿಗೆಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
      step2Trismus:
        'ಹಂತ 2. ಕ್ಯಾಮೆರಾವನ್ನು ನೇರವಾಗಿ ನೋಡಿ ಮತ್ತು 3 ಸೆಕೆಂಡುಗಳ ಕಾಲ ನಿಮ್ಮ ಬಾಯಿಯನ್ನು ಸಾಧ್ಯವಾದಷ್ಟು ಅಗಲವಾಗಿ ತೆರೆಯಿರಿ.',
      step2PeakStart: 'ಈಗ ನಿಮ್ಮ ಬಾಯಿಯನ್ನು ಅಗಲವಾಗಿ ತೆರೆಯಿರಿ ಮತ್ತು 3 ಸೆಕೆಂಡು ಹಿಡಿದಿಟ್ಟುಕೊಳ್ಳಿ.',
      step2Complete: 'ಬಾಯಿ ತೆರೆಯುವ ಅಳತೆ ದಾಖಲಾಗಿದೆ. ಮುಂದುವರಿಯಿರಿ.',
      step4Referral:
        'ಹಂತ 4. ವೈದ್ಯರ QR ಕೋಡ್ ಹೊಂದಿರುವ ಉಲ್ಲೇಖ ಪಿಡಿಎಫ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ ಮತ್ತು ಹತ್ತಿರದ ಸರ್ಕಾರಿ PHC ಆಸ್ಪತ್ರೆಯನ್ನು ನೋಡಿ.',
      step5Inhale: 'ನಿಧಾನವಾಗಿ ಉಸಿರು ಒಳಗೆ ತೆಗೆದುಕೊಳ್ಳಿ.',
      step5Hold: 'ಉಸಿರನ್ನು ಸ್ವಲ್ಪ ಸಮಯ ಹಿಡಿದಿಟ್ಟುಕೊಳ್ಳಿ.',
      step5Exhale: 'ನಿಧಾನವಾಗಿ ಉಸಿರು ಹೊರಗೆ ಬಿಡಿ.',
      step5Done: 'ತುಡಿತ ಕಡಿಮೆಯಾಗಿದೆ. ತಂಬಾಕು ಮುಕ್ತರಾಗಿರಲು ಅಭಿನಂದನೆಗಳು!',
    },
  },
  hi: {
    appName: 'मुखरक्षा (MukhaRaksha)',
    tagline: 'गोपनीयता-प्रथम ओरल प्री-कैंसर, ट्रिस्मस और तंबाकू ट्राइएज',
    disclaimerBanner:
      'केवल प्रारंभिक जांच (Pre-Screening) — यह कैंसर का चिकित्सकीय निदान नहीं है। कृपया दंत या ENT डॉक्टर से पुष्टि करें।',
    privacyBadge: 'प्राइवेसी शील्ड सक्रिय: चेहरा ब्लर और ज़ीरो सर्वर स्टोरेज',
    ashaMode: 'आशा / कैंप मोड',
    selfMode: 'स्व-जांच मोड',
    offlineReady: 'ऑफ़लाइन एज रेडी',
    voiceOn: 'वॉइस गाइड ऑन',
    voiceMuted: 'वॉइस म्यूट',
    steps: [
      '1. फ़ोटो और सर्वे',
      '2. मुंह खुलने की जांच',
      '3. AI विश्लेषण',
      '4. PHC रेफरल & QR',
      '5. तंबाकू छोड़ें',
    ],
    consentTitle: 'सहमति और गोपनीयता गारंटी',
    consentBody:
      'विश्लेषण से पहले मुंह के बाहर का चेहरा इसी डिवाइस पर ब्लर कर दिया जाता है, EXIF डेटा हटाया जाता है, और कोई भी फ़ोटो या व्यक्तिगत जानकारी सर्वर पर सेव नहीं होती।',
    consentCheck:
      'मैं समझता/समझती हूँ कि यह केवल प्रारंभिक जोखिम जांच है (मेडिकल निदान नहीं) और मैं सहमति देता/देती हूँ।',
    consentStart: 'सुरक्षित जांच शुरू करें',
    speakLabel: 'सुनें',
    surveyTitle: '5-प्रश्नों की आदत और लक्षण जांच',
    qAge: 'उम्र (वर्ष)',
    qTobaccoYrs: 'गुटखा / खैनी / सुपारी / बीड़ी के उपयोग के वर्ष',
    qUlcer14d: 'क्या 14 दिनों से अधिक समय से ठीक न होने वाला मुंह का छाला है?',
    qSpicyBurn: 'क्या मसालेदार खाना खाने पर मुंह में जलन होती है?',
    qMouthDiff: 'क्या मुंह पूरा खोलने में कठिनाई या जकड़न होती है?',
    yes: 'हाँ',
    no: 'नहीं',
    nextStep: 'आगे बढ़ें',
    prevStep: 'पीछे',
    oralSiteLabel: 'मुंह में धब्बा या छाला कहाँ है, चुनें',
    quitlineCta: 'राष्ट्रीय तंबाकू क्विटलाइन पर कॉल करें (1800-11-2356)',
    voice: {
      step1Camera:
        'चरण 1. पांच छोटे सवालों के जवाब दें, फिर फ्लैश ऑन करके गाल के अंदर या जीभ की साफ फोटो लें।',
      step2Trismus:
        'चरण 2. कैमरे की ओर सीधे देखें और 3 सेकंड के लिए अपना मुंह जितना हो सके उतना चौड़ा खोलें।',
      step2PeakStart: 'अब अपना मुंह पूरा खोलें और 3 सेकंड तक रखें।',
      step2Complete: 'मुंह खुलने की माप रिकॉर्ड हो गई है। आगे बढ़ें।',
      step4Referral:
        'चरण 4. डॉक्टर क्यूआर कोड के साथ अपनी रेफरल पीडीएफ डाउनलोड करें और नजदीकी सरकारी पीएचसी देखें।',
      step5Inhale: 'नाक से धीरे-धीरे सांस अंदर लें।',
      step5Hold: 'सांस को हल्के से रोकें।',
      step5Exhale: 'मुंह से धीरे-धीरे सांस बाहर छोड़ें।',
      step5Done: 'तंबाकू की तलब कम हो गई है। बहुत बढ़िया!',
    },
  },
};

export function speakText(text: string, lang: Lang, force = false, voiceEnabled = true): void {
  if (!force && !voiceEnabled) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  } catch {
    // Graceful no-op on browsers without speech synthesis
  }
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // No-op
  }
}
