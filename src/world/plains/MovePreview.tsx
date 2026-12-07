import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { gearSeen } from "@shared/plainsGear";
import { chargeGrowth, jobRadius, type Job } from "@shared/plainsJobs";
import { ClawShot, CritSpark, RainCharge, SHOT_MS, ZoneFx } from "./ClassFx";
import { zoneLasts } from "./fieldEffects";
import { artClock } from "./artClock";
import { FighterArt } from "./FighterArt";
import { FlyingArrow } from "./FlyingArrow";
import { MonsterArt } from "./MonsterArt";
import { PREVIEW_FOCUS, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_WIDTH, previewFrame, STAND_IN_LOOK, type MoveId } from "./moveTimeline";
import { MONSTER_ART } from "./plainsArt";
import { depthOf, fixedCamera, TILT } from "./plainsCamera";
import { weaponLook } from "./gearLook";
import { ROLL_KNEEL } from "./classPoses";
import { TRAIL_MS, SkillTrail } from "./SkillFx";

const CAM = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_FOCUS);
const FLAT = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, { x: PREVIEW_WIDTH / 2 / PREVIEW_K, z: PREVIEW_HEIGHT / 2 / (PREVIEW_K * TILT) });
const SHIFT = CAM.project([0, 0, 0]);
const SNAIL = "green-snail";
const SNAIL_RISE = (MONSTER_ART[SNAIL].width * MONSTER_ART[SNAIL].aspect * PREVIEW_K) / 2;
const HIT_FLASH_MS = 160;
const CRIT_MS = 800;
const GROUND_DEPTH = -100000;
const TOP_DEPTH = 100000;

export const MovePreview = memo(function MovePreview({ job, move, t }: { job: Job; move: MoveId; t: number }) {
  const { fighter, snail, effects, crits } = previewFrame(job, move, t);
  const foot = FLAT.project([fighter.x, 0, fighter.z]);
  const snailFoot = FLAT.project([snail.x, 0, snail.z]);
  const charging = fighter.charging ?? null;
  const size = weaponLook(gearSeen(fighter.gear).sword).size;
  return (
    <View pointerEvents="none" style={styles.world}>
      {effects.map((e) =>
        e.kind === "trail" && t - e.at <= TRAIL_MS ? (
          <View key={`t${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: e.skill === "blink" ? GROUND_DEPTH : depthOf(Math.min(e.from.z, e.to.z)) - 1 }]}>
            <SkillTrail cam={FLAT} from={e.from} to={e.to} age={t - e.at} skill={e.skill} />
          </View>
        ) : null
      )}
      {effects.map((e) =>
        e.kind === "zone" && e.skill === "cleave" && t - e.at <= zoneLasts(e.skill, e.lasts) ? (
          <View key={`g${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH }]}>
            <ZoneFx cam={FLAT} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={t - e.at} />
          </View>
        ) : null
      )}
      {charging !== null && fighter.charged === "arrowrain" ? (
        <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH }]}>
          <RainCharge cam={FLAT} at={snail} radius={jobRadius("arrowrain", 1)} share={chargeGrowth("arrowrain", t - charging)} now={t} />
        </View>
      ) : null}
      <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(snail.z), transform: [{ translateX: snailFoot.x }, { translateY: snailFoot.y }] }]}>
        <MonsterArt k={PREVIEW_K} kind={SNAIL} right={false} hit={t - snail.hitAt < HIT_FLASH_MS} lift={0} glide={0} hp={1} ring={null} stomp={null} bare />
      </View>
      <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(fighter.z), transform: [{ translateX: foot.x }, { translateY: foot.y }] }]}>
        <FighterArt cam={FLAT} fighter={fighter} look={STAND_IN_LOOK} now={artClock(fighter, t)} name={null} bare />
      </View>
      {effects.map((e) =>
        e.kind === "shot" && e.shot === "arrow" && t >= e.at && t - e.at <= SHOT_MS ? (
          <FlyingArrow key={`a${e.id}`} cam={FLAT} from={e.from} to={e.to} rise={SNAIL_RISE} age={t - e.at} look={STAND_IN_LOOK} size={size} kneel={e.rolled ? ROLL_KNEEL : 0} />
        ) : null
      )}
      <View pointerEvents="none" style={[styles.origin, { zIndex: TOP_DEPTH }]}>
        {effects.map((e) => {
          const age = t - e.at;
          if (e.kind === "shot" && e.shot === "claw" && age <= SHOT_MS) return <ClawShot key={`c${e.id}`} cam={FLAT} to={e.to} rise={SNAIL_RISE} age={age} crossed={(e.nth ?? 0) % 2 === 1} />;
          if (e.kind === "zone" && e.skill !== "cleave" && age <= zoneLasts(e.skill, e.lasts)) return <ZoneFx key={`z${e.id}`} cam={FLAT} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={age} />;
          return null;
        })}
        {crits.map((crit) => {
          const age = t - crit.at;
          if (age >= CRIT_MS) return null;
          const at = FLAT.project([crit.x, 0, crit.z]);
          return (
            <View key={crit.at} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 - age / CRIT_MS }]}>
              <CritSpark x={at.x} y={at.y - SNAIL_RISE} size={0.9 * PREVIEW_K * (1 + 0.3 * Math.max(0, 1 - age / 200))} />
            </View>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  world: { position: "absolute", left: 0, top: 0, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT, transform: [{ translateX: SHIFT.x }, { translateY: SHIFT.y }] },
  origin: { position: "absolute", left: 0, top: 0 },
});
