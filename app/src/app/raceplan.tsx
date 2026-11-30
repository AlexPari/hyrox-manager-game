import * as Haptics from "expo-haptics";
import { Redirect, router } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import {
  decideWeek,
  divisionConfig,
  effects,
  expectedPlace,
  expectedRaceRating,
  fastHeal,
  isWorldsWeek,
  pacingOutcome,
  physio,
  placeRewards,
  profiles,
  raceCity,
  raceIndexForWeek,
  readiness,
  timeForRating,
  type Pacing,
  type WeekChoices,
} from "@sim";
import { Hud } from "@/components/Hud";
import { Icon, type IconName } from "@/components/Icon";
import { Ring } from "@/components/Ring";
import { Button, Card, Label, Row, Screen, Segmented, T } from "@/components/ui";
import { flag, placeOf } from "@/data/places";
import { useGame } from "@/game/store";
import { num, ordinal, pacingInfo, raceTime } from "@/format";
import { Coach } from "@/components/Coach";
import { raceDayExtras } from "@/game/rules";
import { color, radius, space } from "@/theme";

export default function RacePlan() {
  const { s, play, draft, setDraft, run, ftue, markSeen } = useGame();
  const tip = ftue.active && !ftue.seen.includes("raceplan:first");
  const [error, setError] = useState<string | null>(null);
  // Set while the week is being played, so the re-render before leaving doesn't redirect.
  const leaving = useRef(false);
  const week = s.week + 1;
  if (leaving.current) return null;
  if (!raceIndexForWeek(s, week)) return <Redirect href="/" />;

  const c = s.config;
  const d = divisionConfig(s);
  const worlds = isWorldsWeek(s, week);
  const city = raceCity(s, week);
  const where = placeOf(city);
  const injured = s.status === "injured";
  const plan: WeekChoices = { pacing: "even", ...(draft ?? decideWeek(s, profiles.active, !injured)) };
  const setPlan = (p: Partial<WeekChoices>) => setDraft({ ...plan, ...p });
  const pacing = plan.pacing ?? "even";
  const abroad = s.abroadRoll < d.abroadShare;
  const fee = d.entryFee + (abroad ? c.coins.travelPerRaceAbroad : 0);
  const { fatigueRace, extra } = raceDayExtras(s, plan, week);
  const best = placeRewards(s, 1, worlds);
  // Both sides of the pacing choice, so a risky plan is a decision, not a guess.
  const out = pacingOutcome(s, pacing, extra);
  const risk = Math.round(out.chance * 100);
  const steady = Math.round((effects(s).consistency ?? 0) * 100);
  const evenPlace = Math.min(expectedPlace(s, expectedRaceRating(s, "even", extra)), d.size);
  const side = (rating: number, place: number) => {
    const p = Math.min(place, d.size);
    const r = placeRewards(s, p, worlds);
    return { place: `~${ordinal(p)}`, detail: `${raceTime(timeForRating(c, rating))} · ${r.points} pts · ${num(r.prize)} coins` };
  };
  const hold = side(out.hold.rating, out.hold.place);
  const blow = out.blow ? side(out.blow.rating, out.blow.place) : null;

  function go(race: boolean) {
    const choice: WeekChoices = { ...plan, race, iceBath: race && !!plan.iceBath, coachCall: race && !!plan.coachCall };
    leaving.current = true;
    if (tip) markSeen("raceplan:first");
    const r = play(choice);
    if (!r.ok) {
      leaving.current = false;
      setError(
        r.error === "notEnoughCoins"
          ? "Not enough coins for the entry fee."
          : r.error === "notEnoughGems"
            ? "Not enough gems for your boosts."
            : r.error === "notEnoughEnergy"
              ? "Not enough energy for this week."
              : r.error === "injured"
                ? "Injured athletes can't race."
                : `Can't play this week (${r.error}).`,
      );
      return;
    }
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    router.replace(race ? "/race" : "/progress");
  }

  return (
    <Screen
      footer={
        <>
          {error ? (
            <T variant="caption" tone="dangerText">
              {error}
            </T>
          ) : null}
          <Row>
            <View style={{ flex: 1.6 }}>
              <Button hero icon="play" label="Start race" sub={`Entry ${num(fee)} coins`} disabled={injured} onPress={() => go(true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button hero variant="secondary" label="Skip race" sub="Full training" onPress={() => go(false)} />
            </View>
          </Row>
        </>
      }
    >
      <Hud back />
      <View style={{ gap: 2 }}>
        <Label>{`Week ${week} · ${worlds ? "World Championships" : "race day"}`}</Label>
        <T variant="h1">Race plan</T>
      </View>

      {tip ? <Coach>Even races at your level. Attack and All-out are faster but can blow up: check both outcomes before you start. Boosts are optional.</Coach> : null}

      <Card style={{ borderWidth: 1.5, borderColor: worlds ? color.gold : color.accent }} tint={worlds ? color.trophyTint : undefined}>
        <Row gap={space.lg}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label" tone="accent">{`${s.division} · ${d.size} athletes${abroad ? " · abroad" : ""}`}</T>
            <T variant="displayTitle" numberOfLines={1}>
              {worlds ? "Worlds" : city}
            </T>
            <T variant="meta" tone="ink2">{`${flag(where.country)}  ${where.countryName}${where.region ? `, ${where.region}` : ""}`}</T>
          </View>
          <Ring value={readiness(s, fatigueRace)} size={76} />
        </Row>
        <Row>
          <View style={styles.tile}>
            <T variant="small" tone="muted">
              If you win
            </T>
            <T variant="bodyStrong">{`${best.points} pts · ${num(best.prize)} coins`}</T>
          </View>
          <View style={styles.tile}>
            <T variant="small" tone="muted">
              Status
            </T>
            <T variant="bodyStrong" style={{ color: s.status === "fit" ? color.success : s.status === "knock" ? color.warning : color.dangerText }}>
              {`${s.status === "fit" ? "Fit" : s.status === "knock" ? "Knock" : "Injured"} · fatigue ${Math.round(fatigueRace)}`}
            </T>
          </View>
        </Row>
        {s.status === "knock" ? (
          <View style={[styles.box, { backgroundColor: color.warningTint }]}>
            <T variant="caption" tone="warning">{`Knock: racing on it costs about ${c.injury.knockPenalty} rating points and has a ${Math.round(c.injury.injuryIfStrained * 100)}% chance to turn into an injury.`}</T>
            <Pressable
              accessibilityRole="button"
              disabled={s.coins < c.coins.physio}
              onPress={() => run((st) => physio(st))}
              style={[styles.row, { backgroundColor: color.surface2 }]}
            >
              <T variant="bodyStrong">Physio session: clear it</T>
              <Row gap={4}>
                <Icon name="coin" size={15} color={color.coin} />
                <T variant="bodyStrong" tone="coin">
                  {num(c.coins.physio)}
                </T>
              </Row>
            </Pressable>
          </View>
        ) : null}
        {injured ? (
          <View style={[styles.box, { backgroundColor: color.dangerTint }]}>
            <T variant="caption" tone="dangerText">{`Injured for ${s.injuryWeeksLeft} more week${s.injuryWeeksLeft > 1 ? "s" : ""}: you can't race.`}</T>
            <Pressable
              accessibilityRole="button"
              disabled={s.gems < c.gems.fastHeal}
              onPress={() => run((st) => fastHeal(st))}
              style={[styles.row, { backgroundColor: color.surface2 }]}
            >
              <T variant="bodyStrong">Fast heal: back now</T>
              <Row gap={4}>
                <Icon name="gem" size={15} color={color.gem} />
                <T variant="bodyStrong" tone="gem">
                  {c.gems.fastHeal}
                </T>
              </Row>
            </Pressable>
          </View>
        ) : null}
      </Card>

      <Card>
        <Label>How hard do you push?</Label>
        <Segmented
          label="Pacing"
          value={pacing}
          onChange={(p) => {
            if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => undefined);
            setPlan({ pacing: p });
          }}
          options={PACING.map((p) => {
            const chance = pacingOutcome(s, p, extra).chance;
            return { key: p, label: pacingInfo[p].label, sub: chance > 0 ? `${Math.round(chance * 100)}% risk` : "No risk", subColor: chance > 0 ? color.warning : undefined };
          })}
        />
        {blow ? (
          <>
            <View style={{ gap: 6 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <T variant="caption" tone="success">{`Holds on · ${100 - risk}%`}</T>
                <T variant="caption" tone="dangerText">{`Blows up · ${risk}%`}</T>
              </Row>
              <View style={styles.odds}>
                <View style={{ flex: 100 - risk, backgroundColor: color.success }} />
                <View style={{ flex: risk, backgroundColor: color.danger }} />
              </View>
            </View>
            <Outcome dot={color.success} title="If you hold on" detail={hold.detail} place={hold.place} />
            <Outcome dot={color.danger} title="If you blow up" detail={blow.detail} place={blow.place} />
          </>
        ) : (
          <Outcome dot={color.accent} title={pacing === "even" ? "Racing your level" : "Steady, smaller swings"} detail={hold.detail} place={hold.place} />
        )}
        <T variant="caption" tone="muted">
          {pacing === "even" ? "Attack and All-out are faster but can blow up." : `Even pace: ~${ordinal(evenPlace)}, no risk.`}
          {blow && steady > 0 ? ` Your psychologist cuts the risk by ${steady}%.` : ""}
        </T>
      </Card>

      {!injured ? (
        <Card>
          <Label>Race day boosts</Label>
          <Boost
            icon="snow"
            label="Ice bath"
            detail={`Fatigue −${c.boosts.iceBathFatigue} before the race`}
            cost={c.gems.iceBath}
            on={!!plan.iceBath}
            disabled={!plan.iceBath && s.gems < c.gems.iceBath}
            onPress={() => setPlan({ iceBath: !plan.iceBath })}
          />
          <Boost
            icon="pulse"
            label="Coach call"
            detail={`+${c.boosts.coachCallBonus} race-day rating`}
            cost={c.gems.coachCall}
            on={!!plan.coachCall}
            disabled={!plan.coachCall && s.gems < c.gems.coachCall}
            onPress={() => setPlan({ coachCall: !plan.coachCall })}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

function Outcome({ dot, title, detail, place }: { dot: string; title: string; detail: string; place: string }) {
  return (
    <View style={styles.outcome}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
          {detail}
        </T>
      </View>
      <T variant="numberM">{place}</T>
    </View>
  );
}

function Boost({ icon, label, detail, cost, on, disabled, onPress }: { icon: IconName; label: string; detail: string; cost: number; on: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.offer, on ? { borderColor: color.gem, backgroundColor: "#16303A" } : null]}
    >
      <View style={styles.offerIcon}>
        <Icon name={icon} size={22} color={color.gem} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong">{label}</T>
        <T variant="caption" tone="muted">
          {disabled ? "Not enough gems" : detail}
        </T>
      </View>
      <View style={[styles.gemPrice, on ? { backgroundColor: color.gem } : null]}>
        <Icon name={on ? "check" : "gem"} size={15} color={on ? color.accentInk : color.gem} />
        <T variant="bodyStrong" style={{ color: on ? color.accentInk : color.gem }}>
          {on ? "On" : `${cost}`}
        </T>
      </View>
    </Pressable>
  );
}

const PACING: Pacing[] = ["conservative", "even", "aggressive", "allout"];

const styles = StyleSheet.create({
  outcome: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 60,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.surface2,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  odds: { height: 10, borderRadius: radius.pill, flexDirection: "row", overflow: "hidden" },
  tile: { flex: 1, backgroundColor: color.surface2, borderRadius: radius.md, padding: space.md, gap: 2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface2,
  },
  box: { borderRadius: radius.md, padding: space.lg, gap: space.md },
  offer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: color.surface2,
    borderRadius: radius.lg,
    padding: space.md,
    borderWidth: 1,
    borderColor: "#2B5966",
  },
  offerIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: color.appShell, alignItems: "center", justifyContent: "center" },
  gemPrice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.gem,
  },
});
