import React, { useMemo } from "react";
import { z } from "zod";
import {
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  spring,
  AbsoluteFill,
  Audio,
  staticFile,
  Sequence,
} from "remotion";
import { THEMES } from "../themes";
import { ArabicText } from "../components/ArabicText";
import { Transliteration } from "../components/Transliteration";
import { Translation } from "../components/Translation";
import { SourceRef } from "../components/SourceRef";
import { RainBackground } from "../components/RainBackground";
import { AmbientRainAudio } from "../components/AmbientRainAudio";
import { CircularProgress } from "../components/CircularProgress";
import { TasbihBeads } from "../components/TasbihBeads";

const COUNT_START_FRAME = 45;
const COUNT_INTERVAL_FRAMES = 45;
const OUTRO_HOLD_FRAMES = 180;
const REWARD_PREVIEW_FRAMES = 90;

export const dhikrCounterSchema = z.object({
  arabic: z.string().default("أَسْتَغْفِرُ اللَّهَ"),
  transliteration: z.string().default("Astaghfirullāh"),
  meaning: z.string().default("I seek the forgiveness of Allah"),
  targetCount: z.number().default(3),
  countType: z.string().default("3 times after prayer"),
  rewardAnimation: z.enum(["none", "foam-forgiveness", "deeds-and-erasure"]).default("none"),
  rewardCaption: z.string().default(""),
  rewardPresentation: z.enum(["hook", "integrated"]).default("integrated"),
  source: z
    .object({
      collection: z.string().optional(),
      hadithNum: z.string().optional(),
      narrator: z.string().optional(),
      authenticity: z.string().optional(),
      sourceUrl: z.string().optional(),
    })
    .optional(),
  theme: z.string().default("midnight"),
  channelName: z.string().default("Islamic Reminders"),
});

export type DhikrCounterProps = z.infer<typeof dhikrCounterSchema>;

export const sampleDhikr: DhikrCounterProps = {
  arabic: "أَسْتَغْفِرُ اللَّهَ",
  transliteration: "Astaghfirullāh",
  meaning: "I seek the forgiveness of Allah",
  targetCount: 3,
  countType: "3 times after prayer",
  rewardAnimation: "none",
  rewardCaption: "",
  rewardPresentation: "integrated",
  source: {
    collection: "Sahih Muslim",
    hadithNum: "591",
    narrator: "Thawban (RA)",
    authenticity: "Sahih",
    sourceUrl: "https://sunnah.com/muslim:591",
  },
  theme: "midnight",
  channelName: "Islamic Reminders",
};

export const calculateDhikrMetadata = async ({
  props,
}: {
  props: DhikrCounterProps;
}) => {
  const rewardPreviewFrames =
    props.rewardAnimation !== "none" && props.rewardPresentation === "hook"
      ? REWARD_PREVIEW_FRAMES
      : 0;
  return {
    durationInFrames:
      COUNT_START_FRAME +
      rewardPreviewFrames +
      Math.max(1, props.targetCount) * COUNT_INTERVAL_FRAMES +
      OUTRO_HOLD_FRAMES,
    props,
  };
};

export const DhikrCounter: React.FC<DhikrCounterProps> = ({
  arabic,
  transliteration,
  meaning,
  targetCount = 33,
  countType = "sunnah-suggested",
  rewardAnimation = "none",
  rewardCaption = "",
  rewardPresentation = "integrated",
  source,
  theme = "midnight",
  channelName = "Islamic Reminders",
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const activeTheme = THEMES[theme] || THEMES.midnight;
  const hasRewardAnimation = rewardAnimation !== "none";
  const isIntegratedPresentation = rewardPresentation === "integrated" && hasRewardAnimation;
  const countStartFrame =
    COUNT_START_FRAME +
    (hasRewardAnimation && rewardPresentation === "hook" ? REWARD_PREVIEW_FRAMES : 0);

  // Entrance spring animations
  const introSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 80 },
  });

  const countEndFrame = Math.max(
    durationInFrames - OUTRO_HOLD_FRAMES,
    countStartFrame + COUNT_INTERVAL_FRAMES,
  );

  const rawCount = interpolate(
    frame,
    [countStartFrame, countEndFrame],
    [0, targetCount],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const currentCount = Math.floor(rawCount);
  const progress = targetCount > 0 ? rawCount / targetCount : 0;
  const isCompleted = currentCount >= targetCount;

  // Pre-calculate exact frame for each bead increment
  const incrementFrames = useMemo(() => {
    const list: number[] = [];
    for (let c = 1; c <= targetCount; c++) {
      const f = Math.round(
        interpolate(c, [0, targetCount], [countStartFrame, countEndFrame], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      );
      list.push(f);
    }
    return list;
  }, [targetCount, countStartFrame, countEndFrame]);

  // Source string
  const sourceLabel = source?.collection
    ? `${source.collection}${source.hadithNum ? ` ${source.hadithNum}` : ""}`
    : "Authentic Sunnah";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#050b14",
        color: activeTheme.textPrimary,
        fontFamily: "'Poppins', sans-serif",
      }}
    >
      <AmbientRainAudio />

      {/* Tactile Bead Click on each count increment */}
      {incrementFrames.map((f, i) => (
        <Sequence key={i} from={f} durationInFrames={6}>
          <Audio src={staticFile("islamic/bead.wav")} volume={0.35} />
        </Sequence>
      ))}

      {/* Resonant Chime when count completes */}
      <Sequence from={countEndFrame} durationInFrames={75}>
        <Audio src={staticFile("islamic/complete.wav")} volume={0.45} />
      </Sequence>

      {/* Background ambient rain & lighting */}
      <RainBackground gradient={activeTheme.backgroundGradient} />

      {/* Main UI Container */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          padding: isIntegratedPresentation ? "36px 40px 12px" : "70px 48px 60px",
          boxSizing: "border-box",
          height: isIntegratedPresentation ? "68%" : "100%",
          ...(isIntegratedPresentation ? { justifyContent: "space-around" as const } : {}),
        }}
      >
        {/* Top Header */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "8px",
            opacity: introSpring,
            transform: `translateY(${interpolate(introSpring, [0, 1], [-20, 0])}px)`,
          }}
        >
          <div
            style={{
              padding: "6px 20px",
              borderRadius: "9999px",
              border: `1px solid ${activeTheme.border}`,
              backgroundColor: "rgba(255, 255, 255, 0.05)",
              backdropFilter: "blur(12px)",
              fontSize: "19px",
              fontWeight: 600,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: activeTheme.accent,
            }}
          >
            {channelName}
          </div>
          <span
            style={{
              fontSize: "17px",
              color: activeTheme.textMuted,
              letterSpacing: "0.05em",
            }}
          >
            Daily Dhikr & Remembrance
          </span>
        </div>

        {/* Central Religious Content */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: isIntegratedPresentation ? "12px" : "24px",
            width: "100%",
            maxWidth: "920px",
            opacity: introSpring,
            transform: `scale(${interpolate(introSpring, [0, 1], [0.94, 1])})`,
          }}
        >
          {/* Arabic Dhikr with glowing typography */}
          <ArabicText
            text={arabic}
            fontSize={
              isIntegratedPresentation
                ? arabic.length > 70 ? 34 : arabic.length > 32 ? 48 : 64
                : arabic.length > 70 ? 42 : arabic.length > 32 ? 58 : 78
            }
            glowColor={activeTheme.accentGlow}
            style={{ width: "100%", maxWidth: "100%" }}
          />

          {/* Transliteration */}
          <Transliteration
            text={transliteration}
            fontSize={transliteration.length > 75 ? 23 : transliteration.length > 40 ? 28 : 34}
            color={activeTheme.textSecondary}
          />

          {/* Translation */}
          <Translation
            text={meaning}
            fontSize={isIntegratedPresentation ? 23 : 28}
            color={activeTheme.textPrimary}
          />
        </div>

        {/* Counter Visual Section: Tasbih beads + Circular Progress */}
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: isIntegratedPresentation ? "480px" : "560px",
            height: isIntegratedPresentation ? "320px" : "400px",
            marginTop: "10px",
          }}
        >
          {/* Tasbih beads arch */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <TasbihBeads
              totalBeads={targetCount}
              currentCount={currentCount}
              width={isIntegratedPresentation ? 460 : 540}
              height={isIntegratedPresentation ? 300 : 380}
              accentColor={activeTheme.accent}
              inactiveColor={activeTheme.beadInactive}
            />
          </div>

          {/* Center Circular Progress Ring */}
          <CircularProgress
            progress={progress}
            currentCount={currentCount}
            targetCount={targetCount}
            size={isIntegratedPresentation ? 220 : 260}
            strokeWidth={12}
            color={activeTheme.accent}
            trackColor="rgba(255, 255, 255, 0.08)"
          />

          {/* Completed badge pop-in */}
          {isCompleted && (
            <div
              style={{
                position: "absolute",
                bottom: "16px",
                padding: "8px 24px",
                borderRadius: "9999px",
                backgroundColor: "rgba(16, 185, 129, 0.9)",
                color: "#ffffff",
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "0.05em",
                boxShadow: "0 0 24px rgba(16, 185, 129, 0.6)",
              }}
            >
              ✓ Alhamdulillah Completed
            </div>
          )}
        </div>

        {/* Footer: Source Attribution & Follow-Along Note */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <SourceRef
            sourceText={sourceLabel}
            authenticity={source?.authenticity || "Sahih"}
          />

          <span
            style={{
              fontSize: "15px",
              color: activeTheme.textMuted,
              letterSpacing: "0.02em",
            }}
          >
            {countType === "sunnah-suggested"
              ? "Recommended Sunnah Dhikr after Salah"
              : countType}
          </span>
        </div>
      </div>
      {isIntegratedPresentation && (
        <RewardAnimationOverlay
          kind={rewardAnimation}
          caption={rewardCaption}
          frame={frame}
          startFrame={COUNT_START_FRAME}
          presentation="integrated"
        />
      )}
      {!isIntegratedPresentation && rewardPresentation === "hook" &&
        rewardAnimation !== "none" && frame >= COUNT_START_FRAME && frame < countStartFrame && (
        <RewardAnimationOverlay
          kind={rewardAnimation}
          caption={rewardCaption}
          frame={frame}
          startFrame={COUNT_START_FRAME}
        />
      )}
      {!isIntegratedPresentation && isCompleted && rewardAnimation !== "none" && (
        <RewardAnimationOverlay
          kind={rewardAnimation}
          caption={rewardCaption}
          frame={frame}
          startFrame={countEndFrame}
        />
      )}
    </AbsoluteFill>
  );
};

const RewardAnimationOverlay: React.FC<{
  kind: "foam-forgiveness" | "deeds-and-erasure";
  caption: string;
  frame: number;
  startFrame: number;
  presentation?: "hook" | "integrated";
}> = ({ kind, caption, frame, startFrame, presentation = "hook" }) => {
  const isPanel = presentation === "integrated";
  const progress = interpolate(frame, [startFrame, startFrame + 90], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fadeIn = interpolate(frame, [startFrame, startFrame + 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const narratedCount = Math.floor(progress * 100);

  const content = (
    <>
      <div style={{ position: "relative", width: "100%", maxWidth: "900px" }}>
        {kind === "foam-forgiveness" ? (
          <div
            style={{
              position: "relative",
              height: isPanel ? "220px" : "410px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {Array.from({ length: 24 }, (_, index) => {
              const delay = (index % 6) * 0.08;
              const bubbleProgress = interpolate(progress, [delay, 1], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              const size = 22 + (index % 5) * 13;
              return (
                <span
                  key={index}
                  style={{
                    position: "absolute",
                    left: `${8 + ((index * 37) % 84)}%`,
                    top: `${18 + ((index * 53) % 64)}%`,
                    width: `${size}px`,
                    height: `${size}px`,
                    borderRadius: "50%",
                    background: "radial-gradient(circle at 30% 30%, #ffffff, #7dd3fc 72%, #0ea5e9)",
                    opacity: 0.75 * (1 - bubbleProgress),
                    transform: `translateY(${-bubbleProgress * (isPanel ? 24 : 100 + (index % 4) * 24)}px) scale(${1 + bubbleProgress * 0.5})`,
                  }}
                />
              );
            })}
            <div style={{ zIndex: 1, textShadow: "0 4px 24px #020617" }}>
              <div style={{ fontSize: isPanel ? "20px" : "30px", color: "#7dd3fc", letterSpacing: "0.12em" }}>
                THE NARRATION DESCRIBES
              </div>
              <div style={{ marginTop: isPanel ? "10px" : "22px", fontSize: isPanel ? "42px" : "64px", fontWeight: 700 }}>
                Forgiveness
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: isPanel ? "12px" : "24px",
              margin: isPanel ? "8px 0" : "40px 0",
            }}
          >
            <RewardCounterCard
              count={narratedCount}
              label="good deeds mentioned"
              symbol="+"
              color="#fbbf24"
              compact={isPanel}
            />
            <RewardCounterCard
              count={narratedCount}
              label="sins erased mentioned"
              symbol="−"
              color="#fca5a5"
              compact={isPanel}
            />
          </div>
        )}
        <div
          style={{
            marginTop: isPanel ? "8px" : "16px",
            fontSize: isPanel ? "21px" : "29px",
            lineHeight: 1.45,
            fontWeight: 600,
          }}
        >
          {caption}
        </div>
        <div
          style={{
            marginTop: isPanel ? "8px" : "24px",
            color: "#94a3b8",
            fontSize: isPanel ? "14px" : "18px",
            letterSpacing: "0.03em",
          }}
        >
          Illustrative animation of the cited hadith, not a literal record.
        </div>
      </div>
    </>
  );
  const integratedStyle = {
    position: "absolute" as const,
    top: "auto",
    bottom: "24px",
    left: 0,
    right: 0,
    width: "100%",
    height: "29%",
    zIndex: 30,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "flex-end",
    padding: "0 50px 24px",
    boxSizing: "border-box" as const,
    opacity: fadeIn,
    color: "#ffffff",
    fontFamily: "'Poppins', sans-serif",
    textAlign: "center" as const,
  };
  const hookStyle = {
    zIndex: 30,
    alignItems: "center",
    justifyContent: "center",
    padding: "90px",
    boxSizing: "border-box" as const,
    backgroundColor: "rgba(3, 8, 17, 0.96)",
    opacity: fadeIn,
    color: "#ffffff",
    fontFamily: "'Poppins', sans-serif",
    textAlign: "center" as const,
  };
  return isPanel
    ? <div style={integratedStyle}>{content}</div>
    : <AbsoluteFill style={hookStyle}>{content}</AbsoluteFill>;
};

const RewardCounterCard: React.FC<{
  count: number;
  label: string;
  symbol: string;
  color: string;
  compact?: boolean;
}> = ({ count, label, symbol, color, compact = false }) => (
  <div
    style={{
      minHeight: compact ? "140px" : "280px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: compact ? "12px 8px" : "26px 18px",
      borderRadius: "28px",
      border: `1px solid ${color}66`,
      background: compact ? "transparent" : `linear-gradient(145deg, ${color}22, rgba(255,255,255,0.04))`,
      boxShadow: compact ? "none" : `0 0 42px ${color}22`,
    }}
  >
    <div style={{ fontSize: compact ? "17px" : "24px", color, fontWeight: 700, textTransform: "uppercase" }}>
      {label}
    </div>
    <div style={{ marginTop: compact ? "8px" : "18px", color, fontSize: compact ? "58px" : "94px", fontWeight: 800, lineHeight: 1 }}>
      {symbol}{count}
    </div>
    <div
      style={{
        marginTop: compact ? "10px" : "22px",
        display: "grid",
        gridTemplateColumns: "repeat(5, 14px)",
        gap: "8px",
      }}
    >
      {Array.from({ length: 10 }, (_, index) => (
        <span
          key={index}
          style={{
            width: "14px",
            height: "14px",
            borderRadius: "50%",
            backgroundColor: color,
            opacity: index < Math.ceil(count / 10) ? 1 : 0.18,
            transform: index < Math.ceil(count / 10) ? "scale(1)" : "scale(0.7)",
          }}
        />
      ))}
    </div>
  </div>
);
