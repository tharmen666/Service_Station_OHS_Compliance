import React, { useState, useEffect, useMemo } from 'react';
import { Volume2, VolumeX, Square } from 'lucide-react';
import { JurisdictionCode, EAST_AFRICA_PRESETS } from '../data/eastAfricaConfig';
import { Language } from '../data/translations';
import { NellyOHSAvatar } from './NellyOHSAvatar';
import {
  DEFAULT_NARRATION_RATE,
  getNellyVoiceState,
  resolveMaleNeuralVoice,
  setNellyVoiceMuted,
  speakNellyNeural,
  stopNellyNarration,
  subscribeNellyVoiceState,
} from '../lib/neuralVoiceEngine';

export interface NellyVoiceBriefingBarProps {
  activePillar: 'forecourtOps' | 'shiftWetstock' | 'shopTraining' | 'executiveAudit';
  jurisdiction: JurisdictionCode;
  lang: Language;
  siteName: string;
  siteCode: string;
  onOpenNelly: () => void;
}

const SPEED_OPTIONS = [
  { value: 0.85, label: '0.85x Calm' },
  { value: 0.94, label: '0.94x Natural' },
  { value: 1.0, label: '1.0x Standard' },
] as const;

export const NellyVoiceBriefingBar: React.FC<NellyVoiceBriefingBarProps> = ({
  activePillar,
  jurisdiction,
  lang,
  siteName,
  siteCode,
  onOpenNelly,
}) => {
  const [rate, setRate] = useState<number>(DEFAULT_NARRATION_RATE);
  const [voiceState, setVoiceState] = useState(getNellyVoiceState);

  useEffect(() => {
    return subscribeNellyVoiceState((next) => setVoiceState(next));
  }, []);

  const resolvedVoice = useMemo(
    () => resolveMaleNeuralVoice(jurisdiction, lang),
    [jurisdiction, lang]
  );

  const preset = EAST_AFRICA_PRESETS[jurisdiction] || EAST_AFRICA_PRESETS.ZA;
  const isPlayingThisBar =
    voiceState.isSpeaking && voiceState.activeSourceId === 'docked-briefing-bar';

  const buildContextBriefingScript = (): string => {
    const l = lang;
    if (l === 'SW') {
      if (activePillar === 'forecourtOps') {
        return `${siteName}, msimbo ${siteCode}. Mwongozo wa ${preset.regulators}. Hakikisha uunganishaji wa waya wa ardhini kabla ya kupakua mafuta ya lori, funga valvu za dhoruba, na tumia vifaa vya plastiki visivyotoa cheche.`;
      }
      if (activePillar === 'shiftWetstock') {
        return `${siteName}. Ukaguzi wa Wetstock na hesabu ya zamu chini ya ${preset.statutoryReference}. Linganisha vipimo vya ATG, nozeli za pampu, na fedha taslimu kabla ya kusaini zamu.`;
      }
      if (activePillar === 'shopTraining') {
        return `${siteName}. Mafunzo ya R638 ya usalama wa chakula na mafunzo ya 3D ya forecourt. Kamilisha asilimia tisini ya hatua za 3D na upite mtihani wa kisheria ili kupata cheti cha SHA-256.`;
      }
      return `${siteName}, ${preset.country}. Ukaguzi mkuu wa usalama chini ya ${preset.statutoryReference}. Fungua ripoti za NCR na usaini nyaraka za kisheria.`;
    }

    if (l === 'ZU') {
      if (activePillar === 'forecourtOps') {
        return `${siteName}, ikhodi ${siteCode}. Izinqubo zokuthulula uphethiloli nokuphepha kwasegaraji. Qinisekisa intambo yokuvikela ugesi omile, uvale amapayipi amanzi, futhi usebenzise ifosholo lepulasitiki elingakhiphi izinhlansi.`;
      }
      if (activePillar === 'shiftWetstock') {
        return `${siteName}. Ukubalwa kweshefti nokuhlolwa kwe-Wetstock. Qhathanisa i-ATG ne-dip yethangi kanye nemali engenile ngaphambi kokusayina nge-SHA-256.`;
      }
      if (activePillar === 'shopTraining') {
        return `${siteName}. Uqeqesho lwe-R638 lokuphepha kokudla noqeqesho lwe-3D. Qedela amaphesenti angamashumi ayisishiyagalolunye bese uphasa ukuhlolwa ukuze uthole isitifiketi.`;
      }
      return `${siteName}. Umbiko omkhulu wezokuphepha nokubuyekezwa kwama-NCR ngaphansi kwe-OHS Act 85 of 1993.`;
    }

    if (l === 'AF') {
      if (activePillar === 'forecourtOps') {
        return `${siteName}, kode ${siteCode}. Tenkwa-aflaai en nood-ESD beheer. Verifieer statiese aarding, maak stormwaterkleppe toe en gebruik slegs nie-vonkende plastiekgereedskap tydens brandstofstortings.`;
      }
      if (activePillar === 'shiftWetstock') {
        return `${siteName}. Skofkontant- en wetstock-rekonsiliasie onder ${preset.statutoryReference}. Vergelyk ATG-lesings met fisiese peilstokke voor SHA-256 aftekening.`;
      }
      if (activePillar === 'shopTraining') {
        return `${siteName}. Regulasie R638 voedselhigiëne en 3D voorhof-opleiding. Voltooi negentig persent van die 3D-stappe en slaag die wetlike toets vir sertifisering.`;
      }
      return `${siteName}. Uitvoerende OHS-oudit en meervoudige terrein-oorsig onder OHS Wet 85 van 1993 en SANS 10089.`;
    }

    if (l === 'XH') {
      return `${siteName}, ikhowudi ${siteCode}. Inkqubo yokhuseleko lwegaraji phantsi kwe-OHS Act 85 of 1993 kunye ne-SANS 10089. Landela onke amanyathelo okhuseleko phambi kokusayina ngokwe-SHA-256.`;
    }

    if (l === 'ST') {
      return `${siteName}, khoutu ${siteCode}. Taolo ya polokeho ya seteishene tlasa OHS Act 85 of 1993 le SANS 10089. Netefatsa ditlhahlobo tsohle pele o tekena ka SHA-256.`;
    }

    if (activePillar === 'forecourtOps') {
      return `${siteName}, site code ${siteCode} in ${preset.country}. Forecourt and fuel operations under ${preset.statutoryReference}. Always connect tanker static earthing, isolate storm drains, and use only a non-sparking plastic spade and hard broom for hydrocarbon spills.`;
    }
    if (activePillar === 'shiftWetstock') {
      return `${siteName}, site code ${siteCode}. Shift cash-up and wetstock reconciliation under ${preset.regulators}. Compare opening stock, deliveries, ATG tank levels, nozzle totalizers, and tendered cash with tolerance capped at ${preset.maxLossTolerancePct} percent.`;
    }
    if (activePillar === 'shopTraining') {
      return `${siteName}. Shop food safety and 3D attendant academy under Regulation R638 and OHS Act 85 of 1993 Section 8 subsection 2 e and Section 13. Complete 90 percent of interactive 3D modules and pass the statutory quiz at 80 percent or above.`;
    }
    return `${siteName}, site code ${siteCode} operating under ${preset.statutoryReference}. Executive governance roll-up, automated NCR tracker, and SHA-256 supervisor sign-off ledger ready for inspection.`;
  };

  const handleToggleBriefing = () => {
    if (isPlayingThisBar) {
      stopNellyNarration();
      return;
    }
    if (voiceState.isMuted) {
      setNellyVoiceMuted(false);
    }
    void speakNellyNeural({
      text: buildContextBriefingScript(),
      countryCode: jurisdiction,
      lang,
      rate,
      sourceId: 'docked-briefing-bar',
    });
  };

  const handleToggleMute = () => {
    setNellyVoiceMuted(!voiceState.isMuted);
  };

  return (
    <section
      data-testid="nelly-voice-briefing-bar"
      aria-label="Nelly Neural Male Voice Control Bar"
      className="flex-shrink-0 w-full bg-[#091124] border-b border-slate-800 px-3 py-2 md:px-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <NellyOHSAvatar size="sm" isSpeaking={voiceState.isSpeaking} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-black text-white whitespace-nowrap">
                Nelly Neural Voice
              </span>
              <span
                data-testid="active-neural-voice-badge"
                className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-mono text-[11px] font-bold truncate"
              >
                {resolvedVoice.voiceId} · Male
              </span>
              <span className="hidden md:inline text-[11px] text-slate-300 truncate">
                {resolvedVoice.displayLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
          <label className="sr-only" htmlFor="nelly-briefing-speed">
            Narration speed
          </label>
          <select
            id="nelly-briefing-speed"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-bold"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={voiceState.isMuted ? 'Unmute Neural Voice' : 'Mute Neural Voice'}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition ${
              voiceState.isMuted
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {voiceState.isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="hidden sm:inline">{voiceState.isMuted ? 'Muted' : 'Audio On'}</span>
          </button>

          <button
            type="button"
            data-testid="docked-briefing-play-btn"
            onClick={handleToggleBriefing}
            className={`h-8 px-3 rounded-lg font-black text-[11px] flex items-center gap-1.5 transition shadow-sm ${
              isPlayingThisBar
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {isPlayingThisBar ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Briefing</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Speak Pillar Briefing</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenNelly}
            className="h-8 px-2.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 text-purple-200 border border-purple-400/40 text-[11px] font-black whitespace-nowrap transition"
          >
            Ask Q&amp;A
          </button>
        </div>
      </div>
    </section>
  );
};
