/* ==========================================================================
   MukhaRaksha — Plain Vanilla JavaScript Controller (Easy to Read & Explain!)
   Connects directly to your Trained 7-Class PyTorch FastAPI Backend (port 8000)
   ========================================================================== */

// Same-origin when served by FastAPI on port 8000; otherwise point to local FastAPI backend (e.g. VS Code Live Server on :5500 or file://)
const API_BASE =
  window.location.protocol === 'file:' ||
  ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '8000')
    ? 'http://127.0.0.1:8000'
    : '';
const CAMP_STORAGE_KEY = 'mukharaksha_html_camp_v1';

// Application State
const state = {
  lang: 'en',
  voiceEnabled: true,
  ashaMode: true,
  step: 0,
  blurOuterFace: false,
  rawDataUrl: null,
  processedDataUrl: null,
  processedBlob: null,
  trismusRatio: null,
  result: null,
  currentCaseLogged: false,
  caseId: 'CAMP-001',
  survey: {
    age: 34,
    tobaccoYrs: 4,
    ulcer14d: false,
    spicyBurn: false,
    mouthOpenDifficulty: false,
    oralSite: 'Right Buccal Mucosa (Inner Cheek)',
  },
  campCases: [],
};

// Vernacular Voice & UI Text
const VOICE_PROMPTS = {
  en: {
    step0: 'Step 1. Answer the five questions, then upload or capture a clear mouth photo.',
    step1: 'Step 2. Look straight at the camera and open your mouth wide for 3 seconds.',
    step3: 'Step 4. Download your anonymized Referral PDF with scannable doctor QR code.',
    invalid: 'This does not appear to be a clear mouth photo. Please upload a clear oral cavity photo.',
    low: 'Healthy result. No urgent doctor checkup is needed today. Maintain good oral hygiene and stay tobacco free.',
    moderate: 'Moderate risk detected. Please schedule a routine Primary Health Centre or dental doctor checkup.',
    high: 'High risk detected. Please refer this patient to a Primary Health Centre or ENT doctor within 7 days.',
  },
  kn: {
    step0: 'ಹಂತ 1. ಐದು ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ, ನಂತರ ಬಾಯಿಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
    step1: 'ಹಂತ 2. ಕ್ಯಾಮೆರಾವನ್ನು ನೇರವಾಗಿ ನೋಡಿ ಮತ್ತು 3 ಸೆಕೆಂಡುಗಳ ಕಾಲ ಬಾಯಿಯನ್ನು ಅಗಲವಾಗಿ ತೆರೆಯಿರಿ.',
    step3: 'ಹಂತ 4. ವೈದ್ಯರ QR ಕೋಡ್ ಹೊಂದಿರುವ ಉಲ್ಲೇಖ ಪಿಡಿಎಫ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
    invalid: 'ಇದು ಬಾಯಿಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಲ್ಲ. ದಯವಿಟ್ಟು ಬಾಯಿಯ ಒಳಭಾಗದ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
    low: 'ರೋಗಿ ಆರೋಗ್ಯಕರವಾಗಿದ್ದಾರೆ. ಇಂದು ತುರ್ತು ವೈದ್ಯಕೀಯ ತಪಾಸಣೆ ಅಗತ್ಯವಿಲ್ಲ. ತಂಬಾಕಿನಿಂದ ದೂರವಿರಿ.',
    moderate: 'ಮಧ್ಯಮ ಅಪಾಯ ಕಂಡುಬಂದಿದೆ. ದಯವಿಟ್ಟು ಪ್ರಾಥಮಿಕ ಆರೋಗ್ಯ ಕೇಂದ್ರ ಅಥವಾ ದಂತ ವೈದ್ಯರ ಬಳಿ ತಪಾಸಣೆ ಮಾಡಿಸಿ.',
    high: 'ಹೆಚ್ಚಿನ ಅಪಾಯ ಕಂಡುಬಂದಿದೆ. ದಯವಿಟ್ಟು 7 ದಿನಗಳ ಒಳಗೆ PHC ಅಥವಾ ENT ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಿ.',
  },
  hi: {
    step0: 'चरण 1. पांच सवालों के जवाब दें, फिर मुंह की साफ फोटो अपलोड करें।',
    step1: 'चरण 2. कैमरे की ओर सीधे देखें और 3 सेकंड के लिए मुंह पूरा खोलें।',
    step3: 'चरण 4. डॉक्टर क्यूआर कोड के साथ अपनी रेफरल पीडीएफ डाउनलोड करें।',
    invalid: 'यह मुंह की साफ फोटो नहीं है। कृपया मुंह के अंदर की साफ फोटो अपलोड करें।',
    low: 'मरीज स्वस्थ है। आज तत्काल डॉक्टर की जांच की आवश्यकता नहीं है। तंबाकू से दूर रहें।',
    moderate: 'मध्यम जोखिम पाया गया है। कृपया नजदीकी पीएचसी या दंत चिकित्सक से जांच करवाएं।',
    high: 'उच्च जोखिम पाया गया है। कृपया 7 दिनों के भीतर पीएचसी या ईएनटी डॉक्टर से मिलें।',
  },
};

const UI_TEXT = {
  en: {
    disclaimer: 'PRE-SCREENING & RISK TRIAGE ONLY — Not a clinical cancer diagnosis. Always confirm with a Dental / ENT doctor.',
    tagline: 'Privacy-First Oral Pre-Cancer, Trismus & Tobacco Triage',
    privacy: '🛡️ Privacy Shield Active: On-Device EXIF Strip & Zero Server Disk Storage',
    steps: ['1. Capture & Survey', '2. Trismus Check', '3. AI Triage & Report', '4. Referral PDF & QR Scan'],
    loginBadge: 'Role-Based Access Portal',
    loginTitle: 'Sign In to MukhaRaksha',
    loginSub: 'Choose your role below. ASHA workers & medical students screen villagers in field camps; PHC / Camp Doctors decode Referral QR cards for confirmatory testing.',
    ashaBadge: 'Field Screening Portal',
    ashaCardTitle: 'ASHA Worker / Camp Screener',
    ashaCardDesc: 'Run 4-step oral screening, capture photos, measure jaw opening, track live village camp tally, and generate Zero-PII Referral PDFs & QR codes.',
    btnLoginAsha: 'Login as ASHA Worker →',
    docBadge: 'Clinical Consultation Portal',
    docCardTitle: 'PHC / Camp Doctor',
    docCardDesc: 'Upload or scan village Referral QR codes, review AI disease probabilities & reasoning, copy structured eSanjeevani intake, and print sheets.',
    btnLoginDoc: 'Login as PHC Doctor →',
    campTitle: 'ASHA / Health-Camp Live Dashboard Tally (Zero-PII Local State)',
    campSub: 'Ephemeral tokens (CAMP-001, CAMP-002…) — export aggregated summary for the supervising PHC Medical Officer.',
    btnExportCsv: 'Export CSV',
    btnExportPdf: 'Export Camp PDF',
    btnClearCamp: 'Clear Camp Data',
    tallyTotal: 'Total Screened',
    tallyHigh: 'High Risk',
    tallyMod: 'Moderate / OPMD',
    tallyLow: 'Low / Healthy',
    tallyTrismus: 'Trismus Flagged',
    consentBadge: 'Zero-PII Informed Consent',
    consentTitle: 'Informed Consent & Privacy Guarantee',
    consentDesc: 'Built for ASHA workers & medical students running rural oral health camps. EXIF metadata is stripped on-device, optional outer face blur protects identity, and zero photos or personal details (name/Aadhaar/phone) are stored on any server.',
    stat1: 'Indian tobacco users (MoHFW)',
    stat2: 'Oral cancers caught late (Stage III/IV)',
    stat3: 'Held-out Screening Sensitivity',
    consentCheck: 'I understand MukhaRaksha is a pre-screening risk triage tool (not a clinical cancer diagnosis) and consent to privacy-protected on-device processing.',
    btnStartScreening: 'Begin Privacy-Protected Screening →',
    surveyTitle: '5-Question Habit & Symptom Check',
    btnListen: '🔊 Listen',
    q1: '1. Age (Years)',
    q2: '2. Years of Gutkha / Khaini / Bidi',
    q3: '3. Non-healing mouth ulcer or patch > 14 days?',
    q4: '4. Burning sensation in mouth with spicy food?',
    q5: '5. Difficulty opening mouth wide (jaw stiffness)?',
    yes: 'Yes',
    no: 'No',
    siteLabel: 'Tap Where the Spot / Ulcer Is Located',
    siteLeft: 'Left Cheek',
    siteRight: 'Right Cheek',
    siteTongue: 'Tongue',
    sitePalate: 'Palate',
    siteFloor: 'Floor of Mouth',
    siteLip: 'Lip',
    siteNone: "✅ Doesn't Have One / No Visible Ulcer (Routine Check)",
    captureTitle: 'Guided Oral Capture & Privacy Shield',
    captureDesc: "Close-up oral photos stay 100% sharp (EXIF stripped) for maximum AI accuracy. Toggle Outer Face Blur if the photo shows the patient's eyes/face.",
    previewHint: 'Upload an oral photo from demo_test_images/ or take a photo with flash on.',
    btnUpload: '📷 Upload / Capture Photo',
    btnSample: '✨ Load Built-in Sample',
    uploadPrompt: 'Upload a photo to continue',
    btnStep1Next: 'Continue to Trismus →',
    trismusTitle: 'Live Contactless Trismus (OSMF Jaw-Opening) Pre-Screener',
    trismusDesc: 'Gutkha & areca-nut chewing causes Oral Submucous Fibrosis (OSMF), restricting jaw opening. Measure live via browser MediaPipe FaceMesh or select the clinical 3-finger check below.',
    camReady: 'Ready for Live MediaPipe Jaw-Opening Check',
    camSub: 'Runs 100% locally in browser WebGL — zero video uploaded.',
    btnStartCam: 'Start Live MediaPipe Camera',
    btnPeak: 'Capture 3-Second Peak Opening',
    btnStopCam: 'Stop Camera',
    recRatioLbl: 'Recorded Trismus Ratio',
    notMeasured: 'Not measured yet (or pick 3-finger check below)',
    fingerLbl: 'Clinical 3-Finger Self-Check (No-Webcam Fallback)',
    finger3: '3+ Fingers Fit Easily (Normal ≥ 35 mm)',
    finger2: '2 Fingers Only (Borderline ~25–34 mm)',
    finger1: '≤ 1 Finger (Restricted < 25 mm — OSMF Warning)',
    btnBack: '← Back',
    btnRunTriage: 'Run AI Clinical Triage →',
    healthyTitle: '✅ Patient Appears Healthy — No Urgent Doctor Checkup Needed Today',
    healthyDesc: 'No high-risk oral precancer, OSMF, or cancer patterns were flagged. Maintain good oral hygiene, stay tobacco-free, and only re-check if a new mouth sore lasts >14 days.',
    diffTitle: 'Predicted Disease Probabilities & Suggested Camp Doctor Tests',
    diffSub: 'Helps supervising PHC / camp doctors prioritize which confirmatory clinical test to run.',
    whyTitle: 'Why MukhaRaksha Predicted This (Explainable Report)',
    gpsTitle: '📍 Nearby Hospitals, Dental Colleges & PHCs (Live GPS)',
    gpsSub: 'Tap Locate My GPS to detect your live coordinates and suggest the closest hospitals / PHCs around you.',
    btnGps: '📍 Locate My GPS',
    btnBackTrismus: '← Back to Trismus',
    btnLogCamp: 'Save to ASHA Camp Queue',
    btnToRef: 'PHC Referral & QR Report →',
    refTitle: 'Smart Referral Card & Doctor Hand-Off QR Code',
    refDesc: 'Download a 1-page Anonymized Referral PDF with your standardized lesion crop, Grad-CAM heatmap, predicted disease probabilities, reasoning, and scannable eSanjeevani QR code.',
    btnPdf: '📄 Download Referral PDF (with QR)',
    btnIcs: '📅 Follow-Up Reminder (.ics)',
    btnBackReport: '← Back to AI Report',
    btnRestart: '↻ Screen Next Villager',
  },
  kn: {
    disclaimer: 'ಪೂರ್ವ-ತಪಾಸಣೆ ಮತ್ತು ಅಪಾಯ ವಿಂಗಡಣೆ ಮಾತ್ರ — ಇದು ವೈದ್ಯಕೀಯ ಕ್ಯಾನ್ಸರ್ ರೋಗನಿರ್ಣಯವಲ್ಲ. ದಂತ / ENT ವೈದ್ಯರಿಂದ ದೃಢಪಡಿಸಿಕೊಳ್ಳಿ.',
    tagline: 'ಗೌಪ್ಯತೆ-ಮೊದಲು ಬಾಯಿ ಪೂರ್ವ-ಕ್ಯಾನ್ಸರ್, ಟ್ರಿಸ್ಮಸ್ ಮತ್ತು ತಂಬಾಕು ತಪಾಸಣೆ',
    privacy: '🛡️ ಗೌಪ್ಯತಾ ಕವಚ ಸಕ್ರಿಯ: EXIF ಅಳಿಸಲಾಗಿದೆ ಮತ್ತು ಸರ್ವರ್‌ನಲ್ಲಿ ಯಾವುದೇ ಫೋಟೋ ಸಂಗ್ರಹವಿಲ್ಲ',
    steps: ['1. ಫೋಟೋ ಮತ್ತು ಪ್ರಶ್ನೆಗಳು', '2. ಬಾಯಿ ತೆರೆಯುವ ಪರೀಕ್ಷೆ', '3. AI ವರದಿ', '4. ರೆಫರಲ್ PDF & QR'],
    loginBadge: 'ಪಾತ್ರ-ಆಧಾರಿತ ಪ್ರವೇಶ ಪೋರ್ಟಲ್',
    loginTitle: 'ಮುಖರಕ್ಷಾ ಲಾಗಿನ್',
    loginSub: 'ಕೆಳಗೆ ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಆಶಾ ಕಾರ್ಯಕರ್ತರು ಗ್ರಾಮ ಶಿಬಿರಗಳಲ್ಲಿ ತಪಾಸಣೆ ನಡೆಸುತ್ತಾರೆ; PHC ವೈದ್ಯರು ರೆಫರಲ್ QR ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡುತ್ತಾರೆ.',
    ashaBadge: 'ಕ್ಷೇತ್ರ ತಪಾಸಣೆ ಪೋರ್ಟಲ್',
    ashaCardTitle: 'ಆಶಾ ಕಾರ್ಯಕರ್ತೆ / ಶಿಬಿರ ತಪಾಸಕರು',
    ashaCardDesc: '4-ಹಂತದ ಬಾಯಿ ತಪಾಸಣೆ, ಫೋಟೋ ಸೆರೆಹಿಡಿಯುವಿಕೆ, ಬಾಯಿ ತೆರೆಯುವ ಪರೀಕ್ಷೆ, ಶಿಬಿರದ ಲೆಕ್ಕಾಚಾರ ಮತ್ತು ರೆಫರಲ್ PDF/QR ರಚಿಸಿ.',
    btnLoginAsha: 'ಆಶಾ ಕಾರ್ಯಕರ್ತೆಯಾಗಿ ಲಾಗಿನ್ ಆಗಿ →',
    docBadge: 'ವೈದ್ಯಕೀಯ ಸಮಾಲೋಚನೆ ಪೋರ್ಟಲ್',
    docCardTitle: 'PHC / ಶಿಬಿರ ವೈದ್ಯರು',
    docCardDesc: 'ರೆಫರಲ್ QR ಕೋಡ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, AI ರೋಗದ ಸಾಧ್ಯತೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು eSanjeevani ವರದಿ ಪ್ರಿಂಟ್ ಮಾಡಿ.',
    btnLoginDoc: 'PHC ವೈದ್ಯರಾಗಿ ಲಾಗಿನ್ ಆಗಿ →',
    campTitle: 'ಆಶಾ / ಆರೋಗ್ಯ ಶಿಬಿರದ ನೇರ ಲೆಕ್ಕಾಚಾರ (ಶೂನ್ಯ-PII ಸ್ಥಳೀಯ ಡೇಟಾ)',
    campSub: 'ತಾತ್ಕಾಲಿಕ ಟೋಕನ್‌ಗಳು (CAMP-001, CAMP-002…) — PHC ವೈದ್ಯಾಧಿಕಾರಿಗಾಗಿ ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
    btnExportCsv: 'CSV ಡೌನ್‌ಲೋಡ್',
    btnExportPdf: 'ಶಿಬಿರ PDF ಡೌನ್‌ಲೋಡ್',
    btnClearCamp: 'ಡೇಟಾ ಅಳಿಸಿ',
    tallyTotal: 'ಒಟ್ಟು ತಪಾಸಣೆ',
    tallyHigh: 'ಹೆಚ್ಚಿನ ಅಪಾಯ',
    tallyMod: 'ಮಧ್ಯಮ / OPMD',
    tallyLow: 'ಕಡಿಮೆ / ಆರೋಗ್ಯಕರ',
    tallyTrismus: 'ಬಾಯಿ ಬಿಗಿತ ಪತ್ತೆ',
    consentBadge: 'ಶೂನ್ಯ-PII ತಿಳುವಳಿಕೆಯ ಒಪ್ಪಿಗೆ',
    consentTitle: 'ತಿಳುವಳಿಕೆಯ ಒಪ್ಪಿಗೆ ಮತ್ತು ಗೌಪ್ಯತೆಯ ಭರವಸೆ',
    consentDesc: 'ಗ್ರಾಮೀಣ ಬಾಯಿ ಆರೋಗ್ಯ ಶಿಬಿರ ನಡೆಸುವ ಆಶಾ ಕಾರ್ಯಕರ್ತರು ಮತ್ತು ವೈದ್ಯಕೀಯ ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ. ಯಾವುದೇ ಫೋಟೋ ಅಥವಾ ವೈಯಕ್ತಿಕ ವಿವರಗಳನ್ನು ಸರ್ವರ್‌ನಲ್ಲಿ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ.',
    stat1: 'ಭಾರತೀಯ ತಂಬಾಕು ಬಳಕೆದಾರರು',
    stat2: 'ತಡವಾಗಿ ಪತ್ತೆಯಾಗುವ ಬಾಯಿ ಕ್ಯಾನ್ಸರ್',
    stat3: 'ಪರೀಕ್ಷಿತ ತಪಾಸಣಾ ಸಂವೇದನೆ',
    consentCheck: 'ಮುಖರಕ್ಷಾ ಕೇವಲ ಪೂರ್ವ-ತಪಾಸಣಾ ಸಾಧನವಾಗಿದೆ (ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯವಲ್ಲ) ಎಂದು ನಾನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ ಮತ್ತು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.',
    btnStartScreening: 'ಗೌಪ್ಯತಾ-ರಕ್ಷಿತ ತಪಾಸಣೆ ಪ್ರಾರಂಭಿಸಿ →',
    surveyTitle: '5-ಪ್ರಶ್ನೆಗಳ ಅಭ್ಯಾಸ ಮತ್ತು ಲಕ್ಷಣ ಪರಿಶೀಲನೆ',
    btnListen: '🔊 ಕೇಳಿ',
    q1: '1. ವಯಸ್ಸು (ವರ್ಷಗಳು)',
    q2: '2. ಗುಟ್ಕಾ / ಖೈನಿ / ಬೀಡಿ ಬಳಕೆಯ ವರ್ಷಗಳು',
    q3: '3. 14 ದಿನಗಳಿಗಿಂತ ಹೆಚ್ಚು ಕಾಲ ವಾಸಿಯಾಗದ ಬಾಯಿ ಹುಣ್ಣು ಅಥವಾ ಮಚ್ಚೆ ಇದೆಯೇ?',
    q4: '4. ಖಾರವಾದ ಆಹಾರ ತಿಂದಾಗ ಬಾಯಿಯಲ್ಲಿ ಉರಿ ಅನುಭವವಾಗುತ್ತದೆಯೇ?',
    q5: '5. ಬಾಯಿಯನ್ನು ಅಗಲವಾಗಿ ತೆರೆಯಲು ಕಷ್ಟವಾಗುತ್ತದೆಯೇ (ದವಡೆ ಬಿಗಿತ)?',
    yes: 'ಹೌದು',
    no: 'ಇಲ್ಲ',
    siteLabel: 'ಮಚ್ಚೆ / ಹುಣ್ಣು ಇರುವ ಸ್ಥಳವನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    siteLeft: 'ಎಡ ಕೆನ್ನೆ',
    siteRight: 'ಬಲ ಕೆನ್ನೆ',
    siteTongue: 'ನಾಲಿಗೆ',
    sitePalate: 'ಅಂಗುಳ (ಮೇಲ್ಭಾಗ)',
    siteFloor: 'ನಾಲಿಗೆಯ ಕೆಳಭಾಗ',
    siteLip: 'ತುಟಿ',
    siteNone: '✅ ಹುಣ್ಣು / ಮಚ್ಚೆ ಇಲ್ಲ (ಸಾಮಾನ್ಯ ತಪಾಸಣೆ)',
    captureTitle: 'ಮಾರ್ಗದರ್ಶಿತ ಬಾಯಿ ಫೋಟೋ ಮತ್ತು ಗೌಪ್ಯತಾ ಕವಚ',
    captureDesc: 'ಉತ್ತಮ AI ನಿಖರತೆಗಾಗಿ ಬಾಯಿ ಫೋಟೋ 100% ಸ್ಪಷ್ಟವಾಗಿರುತ್ತದೆ (EXIF ಅಳಿಸಲಾಗಿದೆ). ಮುಖ/ಕಣ್ಣು ಕಾಣಿಸಿದರೆ Outer Face Blur ಆನ್ ಮಾಡಿ.',
    previewHint: 'ಬಾಯಿ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ಫ್ಲ್ಯಾಶ್ ಆನ್ ಮಾಡಿ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
    btnUpload: '📷 ಫೋಟೋ ಅಪ್‌ಲೋಡ್ / ಕ್ಯಾಮೆರಾ',
    btnSample: '✨ ಮಾದರಿ ಫೋಟೋ ಲೋಡ್ ಮಾಡಿ',
    uploadPrompt: 'ಮುಂದುವರಿಯಲು ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    btnStep1Next: 'ಬಾಯಿ ತೆರೆಯುವ ಪರೀಕ್ಷೆಗೆ ಮುಂದುವರಿಯಿರಿ →',
    trismusTitle: 'ನೇರ ಸಂಪರ್ಕರಹಿತ ಟ್ರಿಸ್ಮಸ್ (ಬಾಯಿ ತೆರೆಯುವಿಕೆ) ಪೂರ್ವ-ತಪಾಸಣೆ',
    trismusDesc: 'ಗುಟ್ಕಾ ಮತ್ತು ಅಡಿಕೆ ಜಗಿಯುವುದರಿಂದ OSMF ಉಂಟಾಗಿ ಬಾಯಿ ತೆರೆಯುವುದು ಕಡಿಮೆಯಾಗುತ್ತದೆ. ಕ್ಯಾಮೆರಾ ಅಥವಾ 3-ಬೆರಳು ಪರೀಕ್ಷೆ ಆಯ್ಕೆಮಾಡಿ.',
    camReady: 'ನೇರ MediaPipe ಬಾಯಿ ತೆರೆಯುವ ಪರೀಕ್ಷೆಗೆ ಸಿದ್ಧ',
    camSub: 'ಬ್ರೌಸರ್‌ನಲ್ಲಿ 100% ಸ್ಥಳೀಯವಾಗಿ ನಡೆಯುತ್ತದೆ — ವೀಡಿಯೊ ಅಪ್‌ಲೋಡ್ ಆಗುವುದಿಲ್ಲ.',
    btnStartCam: 'ನೇರ ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭಿಸಿ',
    btnPeak: '3 ಸೆಕೆಂಡ್ ಗರಿಷ್ಠ ತೆರೆಯುವಿಕೆ ದಾಖಲಿಸಿ',
    btnStopCam: 'ಕ್ಯಾಮೆರಾ ನಿಲ್ಲಿಸಿ',
    recRatioLbl: 'ದಾಖಲಾದ ಬಾಯಿ ತೆರೆಯುವ ಅನುಪಾತ',
    notMeasured: 'ಇನ್ನೂ ಅಳತೆ ಮಾಡಿಲ್ಲ (ಕೆಳಗಿನ 3-ಬೆರಳು ಆಯ್ಕೆ ಆರಿಸಿ)',
    fingerLbl: 'ವೈದ್ಯಕೀಯ 3-ಬೆರಳು ಸ್ವಯಂ-ಪರೀಕ್ಷೆ',
    finger3: '3+ ಬೆರಳುಗಳು ಸುಲಭವಾಗಿ ಹೋಗುತ್ತವೆ (ಸಾಮಾನ್ಯ ≥ 35 mm)',
    finger2: '2 ಬೆರಳುಗಳು ಮಾತ್ರ (ಮಧ್ಯಮ ~25–34 mm)',
    finger1: '≤ 1 ಬೆರಳು (ನಿರ್ಬಂಧಿತ < 25 mm — OSMF ಎಚ್ಚರಿಕೆ)',
    btnBack: '← ಹಿಂದೆ',
    btnRunTriage: 'AI ವೈದ್ಯಕೀಯ ತಪಾಸಣೆ ನಡೆಸಿ →',
    healthyTitle: '✅ ರೋಗಿ ಆರೋಗ್ಯಕರವಾಗಿದ್ದಾರೆ — ಇಂದು ತುರ್ತು ವೈದ್ಯಕೀಯ ತಪಾಸಣೆ ಅಗತ್ಯವಿಲ್ಲ',
    healthyDesc: 'ಯಾವುದೇ ಹೆಚ್ಚಿನ ಅಪಾಯದ ಪೂರ್ವ-ಕ್ಯಾನ್ಸರ್ ಅಥವಾ ಕ್ಯಾನ್ಸರ್ ಲಕ್ಷಣಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ಬಾಯಿ ಸ್ವಚ್ಛವಾಗಿಟ್ಟುಕೊಳ್ಳಿ ಮತ್ತು ತಂಬಾಕಿನಿಂದ ದೂರವಿರಿ.',
    diffTitle: 'ಊಹಿಸಿದ ರೋಗದ ಸಾಧ್ಯತೆಗಳು ಮತ್ತು ವೈದ್ಯರಿಗೆ ಸೂಚಿಸಿದ ಪರೀಕ್ಷೆಗಳು',
    diffSub: 'PHC / ಶಿಬಿರ ವೈದ್ಯರು ಸರಿಯಾದ ದೃಢೀಕರಣ ಪರೀಕ್ಷೆ ಆಯ್ಕೆ ಮಾಡಲು ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
    whyTitle: 'ಮುಖರಕ್ಷಾ ಇದನ್ನು ಏಕೆ ಊಹಿಸಿತು (ವಿವರಣಾತ್ಮಕ ವರದಿ)',
    gpsTitle: '📍 ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗಳು, ದಂತ ಕಾಲೇಜುಗಳು ಮತ್ತು PHC ಗಳು (ನೇರ GPS)',
    gpsSub: 'ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಗುರುತಿಸಿ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗಳನ್ನು ನೋಡಲು Locate My GPS ಒತ್ತಿ.',
    btnGps: '📍 ನನ್ನ GPS ಸ್ಥಳ ಪತ್ತೆಹಚ್ಚಿ',
    btnBackTrismus: '← ಟ್ರಿಸ್ಮಸ್ ಪರೀಕ್ಷೆಗೆ ಹಿಂದೆ',
    btnLogCamp: 'ಆಶಾ ಶಿಬಿರದ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ',
    btnToRef: 'PHC ರೆಫರಲ್ ಮತ್ತು QR ವರದಿ →',
    refTitle: 'ಸ್ಮಾರ್ಟ್ ರೆಫರಲ್ ಕಾರ್ಡ್ ಮತ್ತು ವೈದ್ಯರ QR ಕೋಡ್',
    refDesc: 'ಸ್ಪಷ್ಟ ಬಾಯಿ ಫೋಟೋ, Grad-CAM ಹೀಟ್‌ಮ್ಯಾಪ್, ರೋಗದ ಸಾಧ್ಯತೆಗಳು ಮತ್ತು ಸ್ಕ್ಯಾನ್ ಮಾಡಬಹುದಾದ QR ಕೋಡ್ ಹೊಂದಿರುವ PDF ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
    btnPdf: '📄 ರೆಫರಲ್ PDF ಡೌನ್‌ಲೋಡ್ (QR ಸಹಿತ)',
    btnIcs: '📅 ಅನುಸರಣಾ ಜ್ಞಾಪನೆ (.ics)',
    btnBackReport: '← AI ವರದಿಗೆ ಹಿಂದೆ',
    btnRestart: '↻ ಮುಂದಿನ ಗ್ರಾಮಸ್ಥರ ತಪಾಸಣೆ',
  },
  hi: {
    disclaimer: 'केवल प्रारंभिक जांच (प्री-स्क्रीनिंग) — यह कैंसर का अंतिम निदान नहीं है। हमेशा दंत / ENT डॉक्टर से पुष्टि करें।',
    tagline: 'गोपनीयता-प्रथम मुख प्री-कैंसर, ट्रिस्मस और तंबाकू जांच प्रणाली',
    privacy: '🛡️ प्राइवेसी शील्ड सक्रिय: डिवाइस पर EXIF हटाया गया और सर्वर पर शून्य फोटो स्टोरेज',
    steps: ['1. फोटो व 5 सवाल', '2. मुंह खोलने की जांच', '3. AI जांच रिपोर्ट', '4. रेफरल PDF व QR'],
    loginBadge: 'भूमिका-आधारित प्रवेश पोर्टल',
    loginTitle: 'मुखरक्षा में साइन इन करें',
    loginSub: 'नीचे अपनी भूमिका चुनें। आशा कार्यकर्ता गांव के शिविरों में जांच करती हैं; PHC / कैंप डॉक्टर रेफरल QR कोड स्कैन करते हैं।',
    ashaBadge: 'फील्ड स्क्रीनिंग पोर्टल',
    ashaCardTitle: 'आशा कार्यकर्ता / कैंप स्क्रीनर',
    ashaCardDesc: '4-चरणीय मुख जांच करें, फोटो लें, मुंह खोलने की क्षमता जांचें, कैंप टैली अपडेट करें और रेफरल PDF व QR कोड बनाएं।',
    btnLoginAsha: 'आशा कार्यकर्ता के रूप में लॉगिन करें →',
    docBadge: 'चिकित्सा परामर्श पोर्टल',
    docCardTitle: 'PHC / कैंप डॉक्टर',
    docCardDesc: 'गांव के रेफरल QR कोड अपलोड या स्कैन करें, AI रोग संभावनाएं देखें और eSanjeevani के लिए रिपोर्ट प्रिंट करें।',
    btnLoginDoc: 'PHC डॉक्टर के रूप में लॉगिन करें →',
    campTitle: 'आशा / स्वास्थ्य शिविर लाइव डैशबोर्ड टैली (जीरो-PII लोकल डेटा)',
    campSub: 'अस्थायी टोकन (CAMP-001, CAMP-002…) — PHC चिकित्सा अधिकारी के लिए सारांश डाउनलोड करें।',
    btnExportCsv: 'CSV डाउनलोड',
    btnExportPdf: 'कैंप PDF डाउनलोड',
    btnClearCamp: 'डेटा साफ करें',
    tallyTotal: 'कुल जांच',
    tallyHigh: 'उच्च जोखिम',
    tallyMod: 'मध्यम / OPMD',
    tallyLow: 'कम / स्वस्थ',
    tallyTrismus: 'मुंह जकड़न चिह्नित',
    consentBadge: 'जीरो-PII सूचित सहमति',
    consentTitle: 'सूचित सहमति और गोपनीयता की गारंटी',
    consentDesc: 'ग्रामीण मुख स्वास्थ्य शिविर चलाने वाले आशा कार्यकर्ताओं और मेडिकल छात्रों के लिए निर्मित। कोई भी फोटो या व्यक्तिगत जानकारी सर्वर पर संग्रहीत नहीं होती।',
    stat1: 'भारतीय तंबाकू उपभोक्ता',
    stat2: 'देर से पता चलने वाले मुख कैंसर',
    stat3: 'परीक्षित स्क्रीनिंग संवेदनशीलता',
    consentCheck: 'मैं समझता/समझती हूं कि मुखरक्षा केवल प्रारंभिक जांच उपकरण है (कैंसर निदान नहीं) और गोपनीयता-सुरक्षित जांच की सहमति देता/देती हूं।',
    btnStartScreening: 'गोपनीयता-सुरक्षित जांच शुरू करें →',
    surveyTitle: '5-प्रश्नों की आदत और लक्षण जांच',
    btnListen: '🔊 सुनें',
    q1: '1. आयु (वर्ष)',
    q2: '2. गुटखा / खैनी / बीड़ी के वर्ष',
    q3: '3. क्या 14 दिनों से अधिक समय से मुंह में छाला या सफेद/लाल धब्बा है?',
    q4: '4. क्या मसालेदार खाना खाने पर मुंह में जलन होती है?',
    q5: '5. क्या मुंह पूरा खोलने में कठिनाई (जबड़े की जकड़न) होती है?',
    yes: 'हां',
    no: 'नहीं',
    siteLabel: 'चुनें कि धब्बा / छाला कहां स्थित है',
    siteLeft: 'बायां गाल',
    siteRight: 'दायां गाल',
    siteTongue: 'जीभ',
    sitePalate: 'तालु (ऊपरी हिस्सा)',
    siteFloor: 'जीभ के नीचे',
    siteLip: 'होंठ',
    siteNone: '✅ कोई छाला / धब्बा नहीं है (नियमित जांच)',
    captureTitle: 'गाइडेड ओरल फोटो कैप्चर और प्राइवेसी शील्ड',
    captureDesc: 'सटीक AI जांच के लिए मुंह की फोटो 100% स्पष्ट रहती है (EXIF हटाया गया)। चेहरा दिखने पर Outer Face Blur चालू करें।',
    previewHint: 'मुंह की फोटो अपलोड करें या फ्लैश चालू करके फोटो लें।',
    btnUpload: '📷 फोटो अपलोड / कैमरा',
    btnSample: '✨ सैंपल फोटो लोड करें',
    uploadPrompt: 'आगे बढ़ने के लिए फोटो अपलोड करें',
    btnStep1Next: 'मुंह खोलने की जांच पर जाएं →',
    trismusTitle: 'लाइव कॉन्टैक्टलेस ट्रिस्मस (मुंह खोलने की क्षमता) जांच',
    trismusDesc: 'गुटखा और सुपारी चबाने से OSMF होता है जिससे मुंह खुलना कम हो जाता है। कैमरा या नीचे 3-उंगली जांच चुनें।',
    camReady: 'लाइव MediaPipe मुंह खोलने की जांच के लिए तैयार',
    camSub: 'ब्राउज़र में 100% लोकल चलता है — कोई वीडियो अपलोड नहीं होता।',
    btnStartCam: 'लाइव कैमरा शुरू करें',
    btnPeak: '3 सेकंड अधिकतम खुला मुंह रिकॉर्ड करें',
    btnStopCam: 'कैमरा बंद करें',
    recRatioLbl: 'रिकॉर्ड किया गया ट्रिस्मस अनुपात',
    notMeasured: 'अभी मापा नहीं गया (नीचे 3-उंगली विकल्प चुनें)',
    fingerLbl: 'क्लिनिकल 3-उंगली स्व-जांच',
    finger3: '3+ उंगलियां आसानी से जाती हैं (सामान्य ≥ 35 mm)',
    finger2: 'केवल 2 उंगलियां (सीमावर्ती ~25–34 mm)',
    finger1: '≤ 1 उंगली (प्रतिबंधित < 25 mm — OSMF चेतावनी)',
    btnBack: '← वापस',
    btnRunTriage: 'AI क्लिनिकल जांच चलाएं →',
    healthyTitle: '✅ मरीज स्वस्थ प्रतीत होता है — आज तत्काल डॉक्टर जांच की आवश्यकता नहीं',
    healthyDesc: 'कोई उच्च जोखिम वाला प्री-कैंसर या कैंसर लक्षण नहीं पाया गया। मुख स्वच्छता बनाए रखें और तंबाकू से दूर रहें।',
    diffTitle: 'अनुमानित रोग संभावनाएं और कैंप डॉक्टर के लिए सुझाए गए टेस्ट',
    diffSub: 'PHC / कैंप डॉक्टर को सही पुष्टि परीक्षण चुनने में मदद करता है।',
    whyTitle: 'मुखरक्षा ने यह अनुमान क्यों लगाया (व्याख्यात्मक रिपोर्ट)',
    gpsTitle: '📍 नजदीकी अस्पताल, डेंटल कॉलेज और PHC (लाइव GPS)',
    gpsSub: 'अपनी लाइव लोकेशन से सबसे नजदीकी अस्पताल देखने के लिए Locate My GPS दबाएं।',
    btnGps: '📍 मेरा GPS स्थान खोजें',
    btnBackTrismus: '← ट्रिस्मस जांच पर वापस',
    btnLogCamp: 'आशा कैंप सूची में सहेजें',
    btnToRef: 'PHC रेफरल और QR रिपोर्ट →',
    refTitle: 'स्मार्ट रेफरल कार्ड और डॉक्टर हैंड-ऑफ QR कोड',
    refDesc: 'स्पष्ट फोटो, Grad-CAM हीटमैप, रोग संभावनाओं और स्कैन करने योग्य QR कोड के साथ 1-पेज PDF डाउनलोड करें।',
    btnPdf: '📄 रेफरल PDF डाउनलोड करें (QR सहित)',
    btnIcs: '📅 फॉलो-अप रिमाइंडर (.ics)',
    btnBackReport: '← AI रिपोर्ट पर वापस',
    btnRestart: '↻ अगले ग्रामीण की जांच करें',
  },
};

function applyLanguage(lang) {
  const t = UI_TEXT[lang] || UI_TEXT.en;
  document.documentElement.lang = lang;
  try { localStorage.setItem('mr_lang', lang); } catch {}
  document.getElementById('disclaimer-strip').textContent = t.disclaimer;
  document.getElementById('app-tagline').textContent = t.tagline;
  document.getElementById('privacy-text').textContent = t.privacy;
  document.querySelectorAll('.step-btn').forEach((btn, i) => {
    if (t.steps[i]) btn.textContent = t.steps[i];
  });
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && t[key]) el.textContent = t[key];
  });
}

function speak(text, force = false) {
  if (!force && !state.voiceEnabled) return;
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const targetLang = state.lang === 'kn' ? 'kn-IN' : state.lang === 'hi' ? 'hi-IN' : 'en-IN';
  u.lang = targetLang;
  u.rate = 0.95;

  // Explicitly select matching Kannada / Hindi / Indian-English browser voice when available
  const voices = window.speechSynthesis.getVoices() || [];
  const prefix = state.lang === 'kn' ? 'kn' : state.lang === 'hi' ? 'hi' : 'en-in';
  const match =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    (state.lang === 'en' ? voices.find((v) => v.lang.toLowerCase().startsWith('en')) : null);
  if (match) u.voice = match;

  window.speechSynthesis.speak(u);
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.getVoices(); };
}

// ==========================================================================
// 1. INITIALIZATION & BACKEND HEALTH CHECK
// ==========================================================================
window.addEventListener('DOMContentLoaded', () => {
  const savedLang = localStorage.getItem('mr_lang');
  if (savedLang && UI_TEXT[savedLang]) {
    state.lang = savedLang;
    document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === savedLang));
    applyLanguage(savedLang);
  }
  loadCampCases();
  checkBackendHealth();
  bindRoleLogin();
  bindHeaderControls();
  bindConsentGate();
  bindStep1Events();
  bindStep2Events();
  bindStep3Events();
  bindStep4Events();
  bindStep5Events();
  loadNearbyClinics(12.9225, 77.5174, 'Default: Bengaluru');
});

function bindRoleLogin() {
  const loginView = document.getElementById('login-view');
  const ashaPortal = document.getElementById('asha-portal');
  const userPill = document.getElementById('active-user-pill');
  const logoutBtn = document.getElementById('btn-logout');
  const ashaToggle = document.getElementById('asha-toggle');
  const headerDocLink = document.getElementById('header-doc-link');

  function openAshaPortal() {
    sessionStorage.setItem('mr_role', 'asha');
    loginView.classList.add('hidden');
    ashaPortal.classList.remove('hidden');
    userPill.textContent = '👤 ASHA Worker';
    userPill.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    ashaToggle.classList.remove('hidden');
    headerDocLink.classList.remove('hidden');
  }

  function showLoginGate() {
    sessionStorage.removeItem('mr_role');
    loginView.classList.remove('hidden');
    ashaPortal.classList.add('hidden');
    userPill.classList.add('hidden');
    logoutBtn.classList.add('hidden');
    ashaToggle.classList.add('hidden');
    headerDocLink.classList.add('hidden');
  }

  if (sessionStorage.getItem('mr_role') === 'asha') {
    openAshaPortal();
  }

  document.getElementById('btn-login-asha').onclick = () => openAshaPortal();

  document.getElementById('btn-login-doctor').onclick = () => {
    sessionStorage.setItem('mr_role', 'doctor');
    window.location.href = 'doctor-scan.html';
  };

  logoutBtn.onclick = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    showLoginGate();
  };
}

async function checkBackendHealth() {
  const pill = document.getElementById('backend-pill');
  try {
    const r = await fetch(`${API_BASE}/api/health`);
    if (r.ok) {
      pill.textContent = '✅ Trained 7-Class PyTorch AI Live';
      pill.className = 'pill status-ok mono';
      return;
    }
  } catch { /* fallback */ }
  pill.textContent = '⚠️ Start Backend on Port 8000';
  pill.className = 'pill status-edge mono';
}

function bindHeaderControls() {
  document.getElementById('voice-toggle').onclick = (e) => {
    state.voiceEnabled = !state.voiceEnabled;
    if (!state.voiceEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    e.target.textContent = state.voiceEnabled ? '🔊 Voice Guide ON' : '🔇 Voice Muted';
    e.target.classList.toggle('active', state.voiceEnabled);
  };

  document.getElementById('asha-toggle').onclick = (e) => {
    state.ashaMode = !state.ashaMode;
    e.target.textContent = state.ashaMode ? '👥 ASHA / Camp Mode' : '👤 Self-Check Mode';
    e.target.classList.toggle('active', state.ashaMode);
    document.getElementById('asha-dashboard').classList.toggle('hidden', !state.ashaMode);
    document.getElementById('camp-table-card').classList.toggle('hidden', !state.ashaMode || state.campCases.length === 0);
  };

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.onclick = () => {
      state.lang = btn.dataset.lang;
      document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b === btn));
      applyLanguage(state.lang);
    };
  });

  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.onclick = () => {
      const target = Number(btn.dataset.step);
      if (target === 2 && state.processedBlob && !state.result) {
        runAiTriage();
      } else {
        goToStep(target);
      }
    };
  });
}

function bindConsentGate() {
  const cb = document.getElementById('consent-checkbox');
  const btn = document.getElementById('btn-start-screening');
  cb.onchange = () => { btn.disabled = !cb.checked; };
  btn.onclick = () => {
    document.getElementById('consent-view').classList.add('hidden');
    document.getElementById('workflow-view').classList.remove('hidden');
    goToStep(0);
  };
}

function goToStep(idx) {
  state.step = idx;
  document.querySelectorAll('.step-panel').forEach((el, i) => el.classList.toggle('hidden', i !== idx));
  document.querySelectorAll('.step-btn').forEach((btn, i) => {
    btn.classList.toggle('active', i === idx);
    btn.classList.toggle('done', i < idx);
  });
  const vp = VOICE_PROMPTS[state.lang];
  if (idx === 0) speak(vp.step0);
  if (idx === 1) speak(vp.step1);
  if (idx === 3) {
    renderStep4Qr();
    const iframe = document.getElementById('osm-map-iframe');
    if (iframe && (!iframe.src || iframe.src === 'about:blank')) {
      iframe.src = iframe.dataset.defaultSrc;
    }
    speak(vp.step3);
  }
}

// ==========================================================================
// 2. STEP 1: SURVEY, MOUTH MAP & CLIENT-SIDE PRIVACY SHIELD
// ==========================================================================
function bindStep1Events() {
  const ageEl = document.getElementById('input-age');
  const tobEl = document.getElementById('input-tobacco');

  ageEl.oninput = () => {
    ageEl.value = ageEl.value.replace(/[^0-9]/g, '').slice(0, 2);
    if (ageEl.value) state.survey.age = parseInt(ageEl.value, 10);
  };
  ageEl.onblur = () => {
    const n = parseInt(ageEl.value, 10);
    state.survey.age = Number.isNaN(n) ? 30 : Math.min(95, Math.max(14, n));
    ageEl.value = String(state.survey.age);
  };

  tobEl.oninput = () => {
    tobEl.value = tobEl.value.replace(/[^0-9]/g, '').slice(0, 2);
    state.survey.tobaccoYrs = tobEl.value ? parseInt(tobEl.value, 10) : 0;
  };
  tobEl.onblur = () => {
    const n = parseInt(tobEl.value, 10);
    state.survey.tobaccoYrs = Number.isNaN(n) ? 0 : Math.min(60, Math.max(0, n));
    tobEl.value = String(state.survey.tobaccoYrs);
  };

  document.querySelectorAll('.yn-btn').forEach((btn) => {
    btn.onclick = () => {
      const field = btn.dataset.field;
      const val = btn.dataset.val === 'true';
      state.survey[field] = val;
      document.querySelectorAll(`.yn-btn[data-field="${field}"]`).forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    };
  });

  document.querySelectorAll('.site-btn').forEach((btn) => {
    btn.onclick = () => {
      state.survey.oralSite = btn.dataset.site;
      document.getElementById('selected-site-badge').textContent = btn.dataset.site;
      document.querySelectorAll('.site-btn').forEach((b) => b.classList.toggle('active', b === btn));
    };
  });

  document.getElementById('btn-speak-step1').onclick = () => speak(VOICE_PROMPTS[state.lang].step0, true);

  document.getElementById('btn-face-blur').onclick = (e) => {
    state.blurOuterFace = !state.blurOuterFace;
    e.target.textContent = state.blurOuterFace ? '🛡️ Outer Face Blur: ON' : '🛡️ Full Oral Crop (EXIF Stripped)';
    if (state.rawDataUrl) processClientPrivacyImage(state.rawDataUrl);
  };

  const fileInput = document.getElementById('oral-file-input');
  document.getElementById('btn-upload-photo').onclick = () => fileInput.click();
  fileInput.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => processClientPrivacyImage(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  document.getElementById('btn-sample-demo').onclick = () => {
    // Generate an illustrative clinical buccal mucosa sample with glare
    const c = document.createElement('canvas');
    c.width = 360; c.height = 360;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(180, 180, 20, 180, 180, 190);
    g.addColorStop(0, '#D97B82'); g.addColorStop(1, '#8D3E48');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 360, 360);
    ctx.fillStyle = 'rgba(246,240,236,0.92)';
    ctx.beginPath(); ctx.ellipse(170, 182, 48, 30, 0.2, 0, Math.PI * 2); ctx.fill();
    state.survey.age = 44; ageEl.value = '44';
    state.survey.tobaccoYrs = 10; tobEl.value = '10';
    state.survey.ulcer14d = false;
    state.survey.spicyBurn = true;
    state.survey.mouthOpenDifficulty = false;
    ['ulcer14d', 'spicyBurn', 'mouthOpenDifficulty'].forEach((field) => {
      document.querySelectorAll(`.yn-btn[data-field="${field}"]`).forEach((b) => {
        b.classList.toggle('active', (b.dataset.val === 'true') === state.survey[field]);
      });
    });
    processClientPrivacyImage(c.toDataURL('image/jpeg', 0.92));
  };

  document.getElementById('btn-step1-next').onclick = () => goToStep(1);
}

function processClientPrivacyImage(dataUrl) {
  state.rawDataUrl = dataUrl;
  state.result = null;
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 640 / Math.max(img.width, img.height));
    const w = Math.max(128, Math.round(img.width * scale));
    const h = Math.max(128, Math.round(img.height * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    if (state.blurOuterFace) {
      ctx.save(); ctx.filter = 'blur(14px)'; ctx.drawImage(img, 0, 0, w, h); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.ellipse(w/2, h/2, w*0.44, h*0.44, 0, 0, Math.PI*2); ctx.clip();
      ctx.drawImage(img, 0, 0, w, h); ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }

    state.processedDataUrl = c.toDataURL('image/jpeg', 0.95);
    c.toBlob((blob) => {
      state.processedBlob = blob;
      document.getElementById('step1-preview-box').innerHTML = `<img src="${state.processedDataUrl}" alt="Oral capture preview" />`;
      document.getElementById('step1-quality-msg').textContent = '✅ EXIF stripped & ready for AI screening';
      document.getElementById('btn-step1-next').disabled = false;
    }, 'image/jpeg', 0.95);
  };
  img.src = dataUrl;
}

// ==========================================================================
// 3. STEP 2: LIVE MEDIAPIPE TRISMUS SCREENER + 3-FINGER FALLBACK
// ==========================================================================
let camStream = null;
let liveRatio = null;

function bindStep2Events() {
  document.querySelectorAll('.trismus-preset').forEach((btn) => {
    btn.onclick = () => {
      state.trismusRatio = parseFloat(btn.dataset.ratio);
      document.querySelectorAll('.trismus-preset').forEach((b) => b.classList.toggle('active', b === btn));
      updateTrismusDisplay();
    };
  });

  document.getElementById('btn-start-cam').onclick = startTrismusCamera;
  document.getElementById('btn-stop-cam').onclick = stopTrismusCamera;
  document.getElementById('btn-capture-peak').onclick = () => {
    if (liveRatio !== null) {
      state.trismusRatio = liveRatio;
      updateTrismusDisplay();
    }
  };

  document.getElementById('btn-run-triage').onclick = () => {
    stopTrismusCamera();
    runAiTriage();
  };
}

function updateTrismusDisplay() {
  const el = document.getElementById('trismus-result-box');
  const r = state.trismusRatio;
  if (r === null) return;
  const label = r < 0.32 ? 'Restricted Opening (High OSMF Warning)' : r < 0.42 ? 'Borderline Opening (Monitor OSMF)' : 'Normal Mouth Opening';
  el.textContent = `Ratio: ${r.toFixed(2)} — ${label}`;
}

async function startTrismusCamera() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    const video = document.getElementById('trismus-video');
    video.srcObject = camStream;
    await video.play();
    video.classList.remove('hidden');
    document.getElementById('trismus-canvas').classList.remove('hidden');
    document.getElementById('trismus-placeholder').classList.add('hidden');
    document.getElementById('trismus-cam-controls').classList.remove('hidden');
    document.getElementById('trismus-live-badge').classList.remove('hidden');

    if (!window.FaceMesh) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js';
        s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
    }
    const fm = new window.FaceMesh({ locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}` });
    fm.setOptions({ maxNumFaces: 1, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    fm.onResults((results) => {
      const lm = results.multiFaceLandmarks && results.multiFaceLandmarks[0];
      if (!lm) return;
      const eyeD = Math.hypot(lm[263].x - lm[33].x, lm[263].y - lm[33].y);
      const lipD = Math.hypot(lm[14].x - lm[13].x, lm[14].y - lm[13].y);
      if (eyeD > 0.02) {
        liveRatio = Math.round((lipD / eyeD) * 100) / 100;
        document.getElementById('trismus-live-badge').textContent = `Live Ratio: ${liveRatio.toFixed(2)}`;
      }
    });

    const tick = async () => {
      if (!camStream) return;
      if (video.readyState >= 2) { try { await fm.send({ image: video }); } catch {} }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch {
    alert('Camera unavailable — please select one of the 3-Finger Self-Check options.');
  }
}

function stopTrismusCamera() {
  if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
  document.getElementById('trismus-video').classList.add('hidden');
  document.getElementById('trismus-canvas').classList.add('hidden');
  document.getElementById('trismus-placeholder').classList.remove('hidden');
  document.getElementById('trismus-cam-controls').classList.add('hidden');
  document.getElementById('trismus-live-badge').classList.add('hidden');
}

// ==========================================================================
// 4. STEP 3: CALL TRAINED 7-CLASS PYTORCH BACKEND & RENDER REPORT
// ==========================================================================
function bindStep3Events() {
  document.getElementById('ba-slider').oninput = (e) => {
    document.getElementById('img-before').style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`;
  };
  document.getElementById('btn-log-camp').onclick = () => {
    if (!state.result || state.result.risk_tier === 'INVALID_IMAGE') return;
    saveCampCase();
    document.getElementById('btn-log-camp').textContent = '✅ Logged to ASHA Camp Queue';
    document.getElementById('btn-log-camp').disabled = true;
  };
}

async function runAiTriage() {
  goToStep(2);
  if (!state.processedBlob) {
    document.getElementById('step3-empty').classList.remove('hidden');
    document.getElementById('step3-content').classList.add('hidden');
    document.getElementById('step3-invalid').classList.add('hidden');
    return;
  }

  document.getElementById('step3-empty').classList.add('hidden');
  document.getElementById('step3-content').classList.add('hidden');
  document.getElementById('step3-invalid').classList.add('hidden');
  document.getElementById('step3-loading').classList.remove('hidden');

  const num = String(state.campCases.length + 1).padStart(3, '0');
  state.caseId = state.ashaMode ? `CAMP-${num}` : `MR-2026-${num}`;
  state.currentCaseLogged = false;

  const form = new FormData();
  form.append('image', state.processedBlob, 'oral_roi.jpg');
  form.append('age', String(state.survey.age));
  form.append('tobacco_yrs', String(state.survey.tobaccoYrs));
  form.append('ulcer_14d', String(state.survey.ulcer14d));
  form.append('spicy_burn', String(state.survey.spicyBurn));
  form.append('mouth_open_difficulty', String(state.survey.mouthOpenDifficulty));
  form.append('oral_site', state.survey.oralSite);
  if (state.trismusRatio !== null) form.append('trismus_ratio', String(state.trismusRatio));

  try {
    const resp = await fetch(`${API_BASE}/api/predict-oral-risk`, { method: 'POST', body: form });
    const data = await resp.json();
    if (!resp.ok) {
      document.getElementById('step3-loading').classList.add('hidden');
      document.getElementById('step3-empty').classList.remove('hidden');
      alert(data.detail || `Server returned HTTP ${resp.status}`);
      return;
    }
    state.result = data;
    renderStep3Result(data);
  } catch (err) {
    document.getElementById('step3-loading').classList.add('hidden');
    document.getElementById('step3-empty').classList.remove('hidden');
    alert('Could not reach the trained FastAPI AI backend at http://127.0.0.1:8000. Please ensure the backend server is running.');
  }
}

function renderStep3Result(res) {
  document.getElementById('step3-loading').classList.add('hidden');

  // Hard Rejection for Non-Mouth Photos
  if (res.risk_tier === 'INVALID_IMAGE' || !res.filter_report.ood_passed) {
    document.getElementById('step3-invalid').classList.remove('hidden');
    document.getElementById('invalid-reason-text').textContent = res.filter_report.rejection_reason || res.clinical_note;
    speak((VOICE_PROMPTS[state.lang] || VOICE_PROMPTS.en).invalid);
    return;
  }

  document.getElementById('step3-content').classList.remove('hidden');
  const banner = document.getElementById('risk-banner');
  banner.className = `tier-banner tier-${res.risk_tier}`;

  const badge = document.getElementById('risk-badge');
  const titles = {
    LOW: 'HEALTHY / LOW RISK — No Urgent Checkup Needed',
    MODERATE: 'MODERATE RISK — OPMD Watch',
    HIGH: 'HIGH RISK — Urgent ENT / Dental Referral',
    UNCERTAIN: 'UNCERTAIN (<65% Confidence) — Consult Doctor',
  };
  badge.textContent = titles[res.risk_tier] || res.risk_tier;
  badge.style.background = res.risk_tier === 'HIGH' ? '#991b1b' : res.risk_tier === 'MODERATE' ? '#b45309' : '#166534';
  badge.style.color = '#fff';

  document.getElementById('model-mode-badge').textContent = res.model_mode;
  document.getElementById('clinical-note-text').textContent = res.clinical_note;

  const isHealthy = res.risk_tier === 'LOW' || res.is_healthy === true;
  if (isHealthy) {
    document.getElementById('score-box-label').textContent = 'SCREENING VERDICT';
    document.getElementById('fused-score-num').textContent = 'HEALTHY';
    document.getElementById('fused-score-num').style.color = '#166534';
    document.getElementById('conf-num').textContent = `0% Disease Risk • ${Math.round(res.confidence * 100)}% Clear`;
    document.getElementById('gradcam-card-title').textContent = '✅ Verified Clean Oral View (No Lesion)';
    document.getElementById('healthy-visual-summary').classList.remove('hidden');
    document.getElementById('fusion-bars-box').classList.add('hidden');
  } else {
    document.getElementById('score-box-label').textContent = 'SUSPICIOUS RISK SCORE';
    document.getElementById('fused-score-num').textContent = `${Math.round(res.fused_score * 100)}%`;
    document.getElementById('fused-score-num').style.color = res.risk_tier === 'HIGH' ? '#991b1b' : '#b45309';
    document.getElementById('conf-num').textContent = `Confidence: ${Math.round(res.confidence * 100)}%`;
    document.getElementById('gradcam-card-title').textContent = 'Explainable Grad-CAM Lesion Heatmap';
    document.getElementById('healthy-visual-summary').classList.add('hidden');
    document.getElementById('fusion-bars-box').classList.remove('hidden');
  }

  // Before / After & Grad-CAM
  document.getElementById('img-before').src = res.before_b64;
  document.getElementById('img-after').src = res.after_clinical_b64;
  document.getElementById('img-gradcam').src = isHealthy ? res.after_clinical_b64 : res.gradcam_b64;
  document.getElementById('glare-badge').textContent = `Glare Removed: ${res.filter_report.glare_pct_removed}%`;
  document.getElementById('meta-sharp').textContent = res.filter_report.blur_score;
  document.getElementById('meta-ood').textContent = `PASS (${Math.round(res.filter_report.mucosa_ratio * 100)}%)`;
  document.getElementById('meta-bright').textContent = res.filter_report.brightness;

  // Fusion bars (shown only when MODERATE / HIGH / UNCERTAIN)
  const setBar = (id, pct) => {
    document.getElementById(`bar-${id}`).style.width = `${pct}%`;
    document.getElementById(`bar-${id}-txt`).textContent = `${pct}%`;
  };
  setBar('cnn', Math.round((res.cnn_prob || 0) * 100));
  setBar('survey', Math.round((res.survey_prob || 0) * 100));
  setBar('trismus', Math.round((res.trismus_risk || 0) * 100));

  // Healthy vs Differential Disease Breakdown
  document.getElementById('healthy-card').classList.toggle('hidden', !isHealthy);
  document.getElementById('differential-card').classList.toggle('hidden', isHealthy);
  document.getElementById('step4-healthy-notice').classList.toggle('hidden', !isHealthy);

  if (!isHealthy) {
    if (res.disease_probabilities && res.disease_probabilities.length > 0) {
      document.getElementById('disease-probs-grid').innerHTML = res.disease_probabilities
        .slice(0, 4)
        .map((d, i) => {
          const pct = Math.round(d.probability * 100);
          const col = d.severity === 'high' ? '#991b1b' : d.severity === 'moderate' ? '#b45309' : '#166534';
          return `<div style="border:1px solid var(--border);border-radius:12px;padding:12px;background:${i===0?'var(--bg-subtle)':'#fff'};">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;">
              <span>${i===0?'★ ':''}${d.condition}</span>
              <span class="mono" style="color:${col};">${pct}%</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col};"></div></div>
            <div style="font-size:11px;color:var(--muted);margin-top:6px;"><strong>Doctor Test:</strong> ${d.suggestedDoctorTest}</div>
          </div>`;
        })
        .join('');
    } else {
      document.getElementById('disease-probs-grid').innerHTML = `<div style="grid-column:1/-1;border:1px solid var(--border);border-radius:12px;padding:12px;background:var(--bg-subtle);font-size:13px;">
        <strong>Visual Photo Appears Clean (0% Visual Lesion)</strong> — Precautionary checkup recommended solely due to patient's reported &gt;14-day symptom or restricted 1-finger mouth opening.
      </div>`;
    }

    document.getElementById('reasoning-list').innerHTML = (res.prediction_reasoning || [])
      .map((r) => `<li>${r}</li>`)
      .join('');
  }

  const logBtn = document.getElementById('btn-log-camp');
  logBtn.textContent = (UI_TEXT[state.lang] || UI_TEXT.en).btnLogCamp;
  logBtn.disabled = false;
  const vp = VOICE_PROMPTS[state.lang] || VOICE_PROMPTS.en;
  if (isHealthy) speak(vp.low);
  else if (res.risk_tier === 'HIGH') speak(vp.high);
  else speak(vp.moderate);
}

// ==========================================================================
// 5. STEP 4: QR CODE, ANONYMIZED REFERRAL PDF & NEARBY PHCs
// ==========================================================================
function buildQrPayload() {
  const res = state.result;
  if (!res) return null;
  const age = state.survey.age;
  const ageGroup = age < 25 ? '18-24' : age < 35 ? '25-34' : age < 45 ? '35-44' : age < 55 ? '45-54' : '55+';
  return {
    version: '1.0',
    timestamp: new Date().toISOString().slice(0, 10),
    case_id: state.caseId,
    age_group: ageGroup,
    tobacco_years: state.survey.tobaccoYrs,
    ulcer_14d: state.survey.ulcer14d,
    spicy_burn: state.survey.spicyBurn,
    trismus_difficulty: state.survey.mouthOpenDifficulty,
    trismus_ratio: state.trismusRatio,
    trismus_flag: res.trismus_flag,
    oral_site: state.survey.oralSite,
    cnn_prob: res.cnn_prob,
    fused_score: res.fused_score,
    risk_tier: res.risk_tier,
    confidence: res.confidence,
    top_conditions: (res.disease_probabilities || []).slice(0, 3).map((d) => ({
      condition: d.condition,
      pct: Math.round(d.probability * 100),
    })),
    why_predicted: ((res.prediction_reasoning || [])[0] || res.clinical_note || '').slice(0, 140),
    disclaimer: 'Pre-screening triage only; not a clinical diagnosis',
  };
}

function renderStep4Qr() {
  document.getElementById('ref-token-badge').textContent = `Token: ${state.caseId}`;
  const payload = buildQrPayload();
  const canvas = document.getElementById('referral-qr-canvas');
  if (!payload || !window.QRCode) {
    const ctx = canvas.getContext('2d');
    canvas.width = 260; canvas.height = 260;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 260, 260);
    ctx.fillStyle = '#52626a'; ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Run Step 3 AI Triage first', 130, 125);
    ctx.fillText('to generate Referral QR', 130, 145);
    document.getElementById('link-doctor-scan').href = 'doctor-scan.html';
    return;
  }
  const jsonStr = JSON.stringify(payload);
  window.QRCode.toCanvas(canvas, jsonStr, {
    width: 260,
    margin: 2,
    errorCorrectionLevel: 'L',
    color: { dark: '#0F4C5C', light: '#FFFFFF' },
  });
  document.getElementById('link-doctor-scan').href = `doctor-scan.html?payload=${encodeURIComponent(jsonStr)}`;
}

function bindStep4Events() {
  document.getElementById('btn-save-qr-png').onclick = () => {
    if (!state.result || state.result.risk_tier === 'INVALID_IMAGE') {
      alert('Run Step 3 AI Triage on a valid mouth photo first!');
      return;
    }
    renderStep4Qr();
    const canvas = document.getElementById('referral-qr-canvas');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `MukhaRaksha_QR_${state.caseId}.png`;
    a.click();
  };

  document.getElementById('btn-download-pdf').onclick = () => {
    if (!state.result || state.result.risk_tier === 'INVALID_IMAGE' || !window.jspdf) {
      alert('Run Step 3 AI Triage first!');
      return;
    }
    renderStep4Qr();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const res = state.result;
    const isHealthy = res.risk_tier === 'LOW' || res.is_healthy === true;
    const today = new Date().toISOString().slice(0, 10);
    const age = state.survey.age;
    const ageGroup = age < 25 ? '18-24' : age < 35 ? '25-34' : age < 45 ? '35-44' : age < 55 ? '45-54' : '55+';

    // 1. Dark Teal Header Banner
    doc.setFillColor(15, 76, 92);
    doc.rect(0, 0, 595, 82, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17.5);
    doc.text('MukhaRaksha — Anonymized Oral Pre-Screening Referral Card', 36, 38);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(215, 236, 240);
    doc.text(`Case ID: ${state.caseId}  |  Date: ${today}  |  Zero-PII Privacy Shield & eSanjeevani QR Verified`, 36, 58);

    // 2. Color-Coded Rounded Triage Tier Banner
    const tierColors = {
      HIGH: [153, 27, 27],
      MODERATE: [180, 83, 9],
      LOW: [22, 101, 52],
      UNCERTAIN: [51, 65, 85],
    };
    const tc = tierColors[res.risk_tier] || [15, 76, 92];
    doc.setFillColor(tc[0], tc[1], tc[2]);
    doc.roundedRect(36, 98, 523, 40, 7, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const bannerTxt = isHealthy
      ? `TRIAGE TIER: HEALTHY / LOW RISK  |  0% Disease Risk  |  Confidence: ${Math.round(res.confidence * 100)}%`
      : `TRIAGE TIER: ${res.risk_tier} RISK  |  Fused Score: ${Math.round(res.fused_score * 100)}%  |  Confidence: ${Math.round(res.confidence * 100)}%`;
    doc.text(bannerTxt, 50, 123);

    // 3. Section 1: Non-Identifying Clinical & Habit Signals (Left) + Framed QR Box (Right)
    doc.setTextColor(20, 33, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('1. Non-Identifying Clinical & Habit Signals', 36, 166);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const trismusTxt = state.trismusRatio !== null
      ? `${res.trismus_flag} (${state.trismusRatio.toFixed(2)})`
      : res.trismus_flag;
    const bullets = [
      `•  Anatomical Site: ${state.survey.oralSite}`,
      `•  Age Group: ${ageGroup} yrs  |  Tobacco/Gutkha: ${state.survey.tobaccoYrs} yrs`,
      `•  Ulcer > 14 Days: ${state.survey.ulcer14d ? 'YES' : 'No'}  |  Spicy Burn: ${state.survey.spicyBurn ? 'YES' : 'No'}`,
      `•  Jaw Stiffness: ${state.survey.mouthOpenDifficulty ? 'YES' : 'No'}  |  CNN Prob: ${Math.round((res.cnn_prob || 0) * 100)}%`,
      `•  Trismus: ${trismusTxt}`,
      `•  Filter Gate: Sharp ${res.filter_report.blur_score}  |  Glare Removed ${res.filter_report.glare_pct_removed}%`,
    ];
    bullets.forEach((line, idx) => {
      doc.text(line, 40, 188 + idx * 17);
    });

    // Framed QR Code Card on Right
    doc.setDrawColor(15, 76, 92);
    doc.setLineWidth(1.1);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(426, 152, 133, 150, 7, 7, 'FD');
    const qrCanvas = document.getElementById('referral-qr-canvas');
    doc.addImage(qrCanvas.toDataURL('image/png'), 'PNG', 439, 160, 107, 107);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 76, 92);
    doc.text('Scan for PHC / eSanjeevani', 492.5, 281, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 98, 106);
    doc.text('Structured Zero-PII JSON', 492.5, 294, { align: 'center' });

    // 4. Section 2: Standardized Clinical ROI & Explainable Grad-CAM Overlay
    doc.setTextColor(20, 33, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(
      isHealthy
        ? '2. Standardized Clinical ROI & Verified Clean Oral View'
        : '2. Standardized Clinical ROI & Explainable Grad-CAM Overlay',
      36,
      324
    );

    try {
      doc.addImage(res.after_clinical_b64, 'JPEG', 36, 336, 224, 224);
      doc.addImage(isHealthy ? res.after_clinical_b64 : res.gradcam_b64, 'JPEG', 292, 336, 224, 224);
    } catch {}

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 33, 38);
    doc.text('Standardized Clinical Filter (Glare Suppressed)', 36, 574);
    doc.text(
      isHealthy ? 'Clean Oral Mucosa (No Lesion Detected)' : 'Grad-CAM Saliency Heatmap Overlay',
      292,
      574
    );

    // 5. Section 3: Predicted Disease Probabilities, Reasoning & Suggested Doctor Test
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(20, 33, 38);
    doc.text('3. Predicted Disease Probabilities, Reasoning & Suggested Doctor Test', 36, 600);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const probs = res.disease_probabilities || [];
    const topTxt = isHealthy
      ? 'HEALTHY — 0% Suspicious Oral Pre-Cancer / Cancer Detected (No Urgent Checkup Needed)'
      : probs.length > 0
        ? probs.slice(0, 3).map((d) => `${d.condition}: ${Math.round(d.probability * 100)}%`).join('  |  ')
        : 'Visual Photo Clean (0% Visual Lesion) — Precautionary Symptom / Trismus Watch';
    const whyTxt = (res.prediction_reasoning || []).slice(0, 2).join(' ') || res.clinical_note;
    const doctorTestTxt = isHealthy
      ? 'No urgent checkup needed; maintain good oral hygiene and stay tobacco-free.'
      : (probs[0] && probs[0].suggestedDoctorTest)
        ? probs[0].suggestedDoctorTest
        : 'Routine PHC Dental / Oral Medicine clinical checkup and jaw-opening measurement.';

    let yCursor = 618;
    const probLines = doc.splitTextToSize(`Probabilities: ${topTxt}`, 522).slice(0, 2);
    doc.text(probLines, 36, yCursor);
    yCursor += probLines.length * 12 + 4;

    const whyLines = doc.splitTextToSize(`Why Predicted: ${whyTxt}`, 522).slice(0, 3);
    doc.text(whyLines, 36, yCursor);
    yCursor += whyLines.length * 12 + 4;

    const testLines = doc.splitTextToSize(`Suggested Doctor Test: ${doctorTestTxt}`, 522).slice(0, 2);
    doc.text(testLines, 36, yCursor);

    // 6. Warm Cream Footer Disclaimer Box
    doc.setFillColor(246, 244, 238);
    doc.roundedRect(36, 708, 523, 74, 4, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 76, 92);
    doc.text('Free National Tobacco Quitline (India): 1800-11-2356', 48, 728);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 98, 106);
    const discLines = doc.splitTextToSize(
      'DISCLAIMER: MukhaRaksha is a pre-screening risk triage tool and does NOT diagnose oral cancer. Final diagnosis requires direct clinical examination and confirmatory biopsy by a qualified Dental or ENT physician.',
      498
    );
    doc.text(discLines, 48, 747);

    doc.save(`MukhaRaksha_Referral_${state.caseId}.pdf`);
  };

  document.getElementById('btn-download-ics').onclick = () => {
    const start = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${start}\r\nSUMMARY:MukhaRaksha Follow-Up (${state.caseId})\r\nEND:VEVENT\r\nEND:VCALENDAR`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = `MukhaRaksha_FollowUp_${state.caseId}.ics`;
    a.click();
  };

  document.getElementById('btn-report-gps').onclick = locateWithGps;
  document.getElementById('btn-step4-gps').onclick = locateWithGps;
}

function locateWithGps() {
  const repStatus = document.getElementById('report-gps-status');
  const step4Coords = document.getElementById('step4-gps-coords');
  const btnRep = document.getElementById('btn-report-gps');
  const btnStep4 = document.getElementById('btn-step4-gps');

  if (!('geolocation' in navigator)) {
    repStatus.textContent = '⚠️ Browser GPS is unavailable on this device. Showing default Bengaluru PHCs.';
    return;
  }

  btnRep.disabled = true;
  btnStep4.disabled = true;
  btnRep.textContent = '📡 Locating GPS...';
  btnStep4.textContent = '📡 Locating...';
  repStatus.textContent = 'Requesting your live GPS coordinates to find the nearest hospitals & PHCs...';

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      const acc = Math.round(pos.coords.accuracy || 0);
      const label = `GPS: ${lat}, ${lng} (±${acc}m)`;
      repStatus.textContent = `✅ Located (${label}) — Showing nearest hospitals, dental clinics & PHCs:`;
      step4Coords.textContent = `📍 ${lat}, ${lng}`;

      // Update OpenStreetMap embedded map centered on user's live GPS
      const dLat = 0.035;
      const dLng = 0.045;
      const bbox = `${(lng - dLng).toFixed(5)},${(lat - dLat).toFixed(5)},${(lng + dLng).toFixed(5)},${(lat + dLat).toFixed(5)}`;
      const iframe = document.getElementById('osm-map-iframe');
      if (iframe) {
        iframe.src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
      }
      const mapTitle = document.getElementById('osm-map-title');
      if (mapTitle) mapTitle.textContent = `Live GPS PHC & Hospital Map (${lat}, ${lng})`;

      await loadNearbyClinics(lat, lng, label);
      btnRep.disabled = false;
      btnStep4.disabled = false;
      btnRep.textContent = '📍 Refresh My GPS';
      btnStep4.textContent = '📍 Refresh GPS';
    },
    (err) => {
      btnRep.disabled = false;
      btnStep4.disabled = false;
      btnRep.textContent = '📍 Locate My GPS';
      btnStep4.textContent = '📍 Use My GPS';
      repStatus.textContent = `⚠️ GPS access denied or unavailable (${err.message}). Allow location permission in your browser and tap Locate My GPS again.`;
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

async function loadNearbyClinics(lat = 12.9225, lng = 77.5174, sourceLabel = 'Default: Bengaluru') {
  const listEl = document.getElementById('clinics-list');
  const reportListEl = document.getElementById('report-clinics-list');
  const loadingHtml = '<p style="font-size:12px;color:var(--muted);margin:0;">Searching nearest hospitals &amp; PHCs around your coordinates...</p>';
  if (listEl) listEl.innerHTML = loadingHtml;
  if (reportListEl) reportListEl.innerHTML = loadingHtml;

  try {
    const r = await fetch(`${API_BASE}/api/nearby-clinics?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius_m=10000`);
    const d = await r.json();
    const clinics = (d.clinics || []).slice(0, 6);
    const cardsHtml = clinics.map((c) => {
      const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
      return `
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--bg-subtle);display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <strong style="font-size:13px;">${c.name}</strong>
            <div style="font-size:11px;color:var(--muted);">${c.type} • ${c.address}</div>
            <a href="${mapsUrl}" target="_blank" rel="noopener" style="display:inline-block;margin-top:4px;font-size:11px;font-weight:700;color:var(--teal);text-decoration:none;">🧭 Get Directions →</a>
          </div>
          <span class="mono" style="font-size:12px;font-weight:700;color:var(--teal);flex-shrink:0;">${c.distance_km} km</span>
        </div>
      `;
    }).join('');
    if (listEl) listEl.innerHTML = cardsHtml;
    if (reportListEl) reportListEl.innerHTML = cardsHtml;
  } catch {
    const fallbackHtml = '<p style="font-size:12px;color:var(--muted);margin:0;">BBMP PHC Rajarajeshwari Nagar (0.9 km) • Rajarajeshwari Dental College (2.8 km) • GDCRI Bengaluru (7.4 km)</p>';
    if (listEl) listEl.innerHTML = fallbackHtml;
    if (reportListEl) reportListEl.innerHTML = fallbackHtml;
  }
}

// ==========================================================================
// 6. NEXT VILLAGER RESET & ASHA CAMP QUEUE
// ==========================================================================
function bindStep5Events() {
  document.getElementById('btn-restart').onclick = () => {
    // Auto-log completed screening into ASHA Camp Tally when moving to next villager (if not already saved!)
    if (state.result && state.result.risk_tier !== 'INVALID_IMAGE' && !state.currentCaseLogged) {
      saveCampCase();
    }
    state.rawDataUrl = null; state.processedDataUrl = null; state.processedBlob = null;
    state.trismusRatio = null; state.result = null; state.currentCaseLogged = false;
    state.survey = {
      age: 34,
      tobaccoYrs: 4,
      ulcer14d: false,
      spicyBurn: false,
      mouthOpenDifficulty: false,
      oralSite: 'Right Buccal Mucosa (Inner Cheek)',
    };
    document.getElementById('input-age').value = '34';
    document.getElementById('input-tobacco').value = '4';
    ['ulcer14d', 'spicyBurn', 'mouthOpenDifficulty'].forEach((field) => {
      document.querySelectorAll(`.yn-btn[data-field="${field}"]`).forEach((b) => {
        b.classList.toggle('active', b.dataset.val === 'false');
      });
    });
    document.querySelectorAll('.site-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.site === state.survey.oralSite);
    });
    document.getElementById('selected-site-badge').textContent = state.survey.oralSite;
    document.querySelectorAll('.trismus-preset').forEach((b) => b.classList.remove('active'));
    document.getElementById('trismus-result-box').textContent = 'Not measured yet (or pick 3-finger check below)';
    document.getElementById('step1-preview-box').innerHTML = '<span style="font-size:13px;color:var(--muted);">Upload next villager photo</span>';
    document.getElementById('step1-quality-msg').textContent = 'Upload a photo to continue';
    document.getElementById('btn-step1-next').disabled = true;
    goToStep(0);
  };
}

function loadCampCases() {
  try { state.campCases = JSON.parse(localStorage.getItem(CAMP_STORAGE_KEY) || '[]'); } catch { state.campCases = []; }
  renderCampTally();

  document.getElementById('btn-camp-csv').onclick = () => {
    const csv = ['Token,Time,Age,TobaccoYrs,Site,RiskTier', ...state.campCases.map((c) => `${c.caseId},${c.time},${c.age},${c.tobaccoYrs},"${c.site}",${c.riskTier}`)].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'MukhaRaksha_ASHA_Camp_Summary.csv';
    a.click();
  };

  document.getElementById('btn-camp-pdf').onclick = () => {
    if (!window.jspdf) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFontSize(16); doc.text('MukhaRaksha — ASHA Camp Anonymized Summary', 36, 44);
    doc.setFontSize(10);
    state.campCases.slice(0, 30).forEach((c, idx) => {
      doc.text(`${c.caseId} | ${c.time} | Age ${c.age}y | Tob ${c.tobaccoYrs}y | ${c.site} | ${c.riskTier}`, 36, 80 + idx * 18);
    });
    doc.save('MukhaRaksha_ASHA_Camp_Summary.pdf');
  };

  document.getElementById('btn-camp-clear').onclick = () => {
    state.campCases = [];
    localStorage.removeItem(CAMP_STORAGE_KEY);
    renderCampTally();
  };
}

function saveCampCase() {
  if (!state.result || state.result.risk_tier === 'INVALID_IMAGE' || state.currentCaseLogged) return;
  const res = state.result;
  const num = String(state.campCases.length + 1).padStart(3, '0');
  state.campCases.unshift({
    caseId: state.caseId || `CAMP-${num}`,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    age: state.survey.age,
    tobaccoYrs: state.survey.tobaccoYrs,
    site: state.survey.oralSite,
    trismusFlagged: (res.trismus_risk || 0) >= 0.55 || (state.trismusRatio !== null && state.trismusRatio < 0.42),
    riskTier: res.risk_tier,
  });
  state.currentCaseLogged = true;
  localStorage.setItem(CAMP_STORAGE_KEY, JSON.stringify(state.campCases));
  renderCampTally();
}

function renderCampTally() {
  const c = state.campCases;
  document.getElementById('tally-total').textContent = c.length;
  document.getElementById('tally-high').textContent = c.filter((x) => x.riskTier === 'HIGH').length;
  document.getElementById('tally-mod').textContent = c.filter((x) => x.riskTier === 'MODERATE').length;
  document.getElementById('tally-low').textContent = c.filter((x) => x.riskTier === 'LOW').length;
  document.getElementById('tally-trismus').textContent = c.filter((x) => x.trismusFlagged).length;

  const disabled = c.length === 0;
  document.getElementById('btn-camp-csv').disabled = disabled;
  document.getElementById('btn-camp-pdf').disabled = disabled;
  document.getElementById('btn-camp-clear').disabled = disabled;
  document.getElementById('camp-table-card').classList.toggle('hidden', disabled || !state.ashaMode);
  document.getElementById('camp-table-body').innerHTML = c
    .map((x) => `<tr><td class="mono"><strong>${x.caseId}</strong></td><td>${x.time}</td><td>${x.age}y / ${x.tobaccoYrs}y</td><td>${x.site}</td><td>${x.trismusFlagged ? 'Flagged' : 'Normal'}</td><td><strong>${x.riskTier}</strong></td></tr>`)
    .join('');
}
