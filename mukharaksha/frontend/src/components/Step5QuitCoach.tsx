'use client';

import React, { useEffect, useState } from 'react';
import { PhoneCall, IndianRupee, Wind, Volume2, RotateCcw } from 'lucide-react';
import { speakText, type CopyBundle, type Lang } from '@/lib/i18n';

interface Step5Props {
  lang: Lang;
  voiceEnabled: boolean;
  t: CopyBundle;
  onBack: () => void;
  onRestart: () => void;
}

const SUBSTITUTES = [
  { name: 'Roasted Saunf (Fennel Seeds)', note: 'Satisfies chewing reflex & freshens mouth naturally' },
  { name: 'Elaichi (Green Cardamom)', note: 'Strong aroma reduces immediate gutkha/paan urge' },
  { name: 'Roasted Cloves (Laung)', note: 'Mild oral warmth without areca-nut fibrosis damage' },
  { name: 'Sip Cool Water Slowly', note: 'Hydrates dry mucosa and breaks the 2-minute craving spike' },
];

export default function Step5QuitCoach({ lang, voiceEnabled, t, onBack, onRestart }: Step5Props) {
  const [pouchesPerDay, setPouchesPerDay] = useState(5);
  const [rupeesPerPouch, setRupeesPerPouch] = useState(10);
  const [sosSeconds, setSosSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (sosSeconds === null) return;
    if (sosSeconds === 0) {
      speakText(t.voice.step5Done, lang, false, voiceEnabled);
      return;
    }
    if (sosSeconds % 12 === 0) {
      speakText(t.voice.step5Inhale, lang, false, voiceEnabled);
    } else if (sosSeconds % 12 === 8) {
      speakText(t.voice.step5Hold, lang, false, voiceEnabled);
    } else if (sosSeconds % 12 === 4) {
      speakText(t.voice.step5Exhale, lang, false, voiceEnabled);
    }
    const timer = setTimeout(() => setSosSeconds((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [sosSeconds, lang, voiceEnabled, t.voice]);

  const dailySpend = pouchesPerDay * rupeesPerPouch;
  const monthlySaved = dailySpend * 30;
  const yearlySaved = dailySpend * 365;

  const breathPhase =
    sosSeconds === null
      ? ''
      : sosSeconds % 12 >= 8
        ? 'Inhale Slowly (4s)...'
        : sosSeconds % 12 >= 4
          ? 'Hold Gently (4s)...'
          : 'Exhale Slowly (4s)...';

  function speakQuitSupport() {
    const msg =
      lang === 'kn'
        ? `ನೀವು ಗುಟ್ಕಾ ತ್ಯಜಿಸಿದರೆ ಪ್ರತಿ ವರ್ಷ ${yearlySaved} ರೂಪಾಯಿ ಉಳಿಸಬಹುದು. ಸಹಾಯಕ್ಕಾಗಿ ರಾಷ್ಟ್ರೀಯ ತಂಬಾಕು ಸಹಾಯವಾಣಿ 1800-11-2356 ಗೆ ಉಚಿತವಾಗಿ ಕರೆ ಮಾಡಿ.`
        : lang === 'hi'
          ? `गुटखा या तंबाकू छोड़ने से आप हर साल ${yearlySaved} रुपये बचा सकते हैं। मुफ्त सहायता के लिए राष्ट्रीय तंबाकू क्विटलाइन 1800-11-2356 पर कॉल करें।`
          : `Quitting gutkha or smokeless tobacco saves your family ${yearlySaved} rupees every year. Call India's free National Tobacco Quitline at 1800-11-2356.`;
    speakText(msg, lang);
  }

  return (
    <div className="space-y-6">
      {/* 1-Tap National Tobacco Quitline Hero Card */}
      <div className="rounded-2xl bg-[#0F4C5C] p-6 text-white">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-teal-100">
              Ministry of Health & Family Welfare (MoHFW) — 100% Free
            </span>
            <h2 className="mt-2 text-2xl font-semibold">
              Vernacular Smokeless Tobacco Quit-Coach
            </h2>
            <p className="mt-1 text-sm text-teal-100">
              Stopping gutkha, khaini, and areca nut today halts early OSMF progression and protects
              your family’s income.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a
              href="tel:1800112356"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#142126] transition hover:bg-amber-300"
            >
              <PhoneCall className="h-4 w-4" />
              {t.quitlineCta}
            </a>
            <button
              type="button"
              onClick={speakQuitSupport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/20"
            >
              <Volume2 className="h-4 w-4" />
              {t.speakLabel}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Gutkha / Khaini / Bidi Rupee Savings Calculator */}
        <div className="clinical-card p-5 sm:p-6 lg:col-span-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-[#142126]">
            <IndianRupee className="h-5 w-5 text-[#0F4C5C]" />
            Family Rupee-Savings Calculator
          </h3>
          <p className="mt-1 text-xs text-[#52626A]">
            Adjust your daily pouches/sticks and price to see what stays in your family’s pocket.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-4">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#52626A]">
                Pouches / Sticks per Day
              </span>
              <input
                type="number"
                min={1}
                max={40}
                value={pouchesPerDay}
                onChange={(e) => setPouchesPerDay(Math.max(1, Number(e.target.value) || 1))}
                className="font-mono-data w-full rounded-lg border border-[#E2DCD0] bg-[#FAF9F5] px-3 py-2 text-base font-bold text-[#142126]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#52626A]">
                Cost per Pouch (₹)
              </span>
              <input
                type="number"
                min={1}
                max={200}
                value={rupeesPerPouch}
                onChange={(e) => setRupeesPerPouch(Math.max(1, Number(e.target.value) || 1))}
                className="font-mono-data w-full rounded-lg border border-[#E2DCD0] bg-[#FAF9F5] px-3 py-2 text-base font-bold text-[#142126]"
              />
            </label>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#166534]/25 bg-[#ECFDF3] p-4">
              <div className="text-xs font-semibold uppercase text-[#166534]">Monthly Savings</div>
              <div className="font-mono-data mt-1 text-2xl font-bold text-[#166534]">
                ₹{monthlySaved.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl border border-[#0F4C5C]/25 bg-[#E6F2F4] p-4">
              <div className="text-xs font-semibold uppercase text-[#0F4C5C]">Yearly Savings</div>
              <div className="font-mono-data mt-1 text-2xl font-bold text-[#0F4C5C]">
                ₹{yearlySaved.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#52626A]">
            In 5 years, quitting saves{' '}
            <strong className="font-mono-data text-[#142126]">
              ₹{(yearlySaved * 5).toLocaleString('en-IN')}
            </strong>{' '}
            — plus avoids catastrophic Stage III/IV oral cancer hospital bills.
          </p>
        </div>

        {/* 2-Minute Craving SOS Breathing Timer + Indian Substitutes */}
        <div className="clinical-card p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-[#142126]">
              <Wind className="h-5 w-5 text-[#0F4C5C]" />
              2-Minute Craving SOS Timer
            </h3>
            {sosSeconds !== null && (
              <button
                type="button"
                onClick={() => setSosSeconds(null)}
                className="text-xs font-semibold text-[#52626A] underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="mt-4 rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-5 text-center">
            {sosSeconds !== null && sosSeconds > 0 ? (
              <>
                <div className="font-mono-data text-4xl font-bold text-[#0F4C5C]">
                  {Math.floor(sosSeconds / 60)}:{String(sosSeconds % 60).padStart(2, '0')}
                </div>
                <div className="mt-2 text-sm font-semibold text-[#166534]">{breathPhase}</div>
                <p className="mt-1 text-xs text-[#52626A]">
                  A nicotine craving peaks and fades within 120 seconds. Stay with it!
                </p>
              </>
            ) : sosSeconds === 0 ? (
              <div className="text-sm font-semibold text-[#166534]">
                Craving wave passed! Drink a glass of water and celebrate this win.
              </div>
            ) : (
              <>
                <p className="text-sm text-[#52626A]">
                  Feeling a sudden urge for gutkha or khaini? Tap SOS for a 120-second guided
                  breathing reset.
                </p>
                <button
                  type="button"
                  onClick={() => setSosSeconds(120)}
                  className="mt-3 rounded-xl bg-[#991B1B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7F1D1D]"
                >
                  Start 2-Minute Craving SOS
                </button>
              </>
            )}
          </div>

          <div className="mt-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#52626A]">
              Practical Indian Chewing Substitutes
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SUBSTITUTES.map((sub) => (
                <div key={sub.name} className="rounded-lg border border-[#E2DCD0] bg-white p-2.5">
                  <div className="text-xs font-semibold text-[#142126]">{sub.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#52626A]">{sub.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Nav */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-[#E2DCD0] bg-white px-5 py-2.5 text-sm font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
        >
          ← {t.prevStep}
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C5C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
        >
          <RotateCcw className="h-4 w-4" />
          Start Next Screening
        </button>
      </div>
    </div>
  );
}
