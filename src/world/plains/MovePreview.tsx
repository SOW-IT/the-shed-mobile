import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { gearSeen } from "@shared/plainsGear";
import { chargeGrowth, isHavenSkill, isLeapSkill, jobRadius, type Job } from "@shared/plainsJobs";
import { useBatterySaver } from "../settings";
import { PinMark, StarAim } from "./ArcherFx";
import { HushMark, NailMark, StarfallAim, StompWave, StormWallAim } from "./ArcherLayer3Fx";
import { CompanionHawk, SpotMark } from "./ArcherFourthFx";
import { hawkFlight } from "./hawks";
import { BarbMark } from "./RogueLayer3Fx";
import { ClawShot, CritSpark, FireballShot, RainCharge, SHOT_MS, ZoneFx } from "./ClassFx";
import { FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS, isGroundZone, zoneLasts } from "./fieldEffects";
import { artClock } from "./artClock";
import { FighterArt } from "./FighterArt";
import { FlyingArrow } from "./FlyingArrow";
import { inPlace, GrandPictures } from "./GrandFx";
import { grandOf, lessFor } from "./grand";
import { SanctuaryAim } from "./MageFx";
import { BurnFlare, FLARE_MS } from "./MageLayer3Fx";
import { MonsterArt } from "./MonsterArt";
import { PREVIEW_FOCUS, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_WALL_LENGTH, PREVIEW_WIDTH, previewFrame, STAND_IN_LOOK, type MoveId } from "./moveTimeline";
import { monsterTall } from "./plainsArt";
import { depthOf, fixedCamera, TILT } from "./plainsCamera";
import { weaponLook } from "./gearLook";
import { ROLL_KNEEL } from "./classPoses";
import { TRAIL_MS, SkillTrail } from "./SkillFx";
import { DazedStars } from "./WarriorFx";
import { LeapAim } from "./WarriorFourthFx";

const CAM = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_FOCUS);
const FLAT = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, { x: PREVIEW_WIDTH / 2 / PREVIEW_K, z: PREVIEW_HEIGHT / 2 / (PREVIEW_K * TILT) });
const SHIFT = CAM.project([0, 0, 0]);
const SNAIL = "green-snail";
const SNAIL_TALL = monsterTall(SNAIL);
const SNAIL_RISE = (SNAIL_TALL * PREVIEW_K) / 2;
/** Where a stunned snail's stars circle, as the field puts them over a monster's head. */
const DAZE_HEIGHT = SNAIL_TALL + 0.15;
const HIT_FLASH_MS = 160;
const CRIT_MS = 800;
const GROUND_DEPTH = -100000;
const TOP_DEPTH = 100000;
const FOOT = { x: 0, z: 0 };

export const MovePreview = memo(function MovePreview({ job, move, t }: { job: Job; move: MoveId; t: number }) {
  const { fighter, snails, aim, effects, crits } = previewFrame(job, move, t);
  const less = lessFor({ saver: useBatterySaver(), still: useReducedMotion(), behind: 0 });
  const foot = FLAT.project([fighter.x, 0, fighter.z]);
  const charging = fighter.charging ?? null;
  const charged = fighter.charged ?? null;
  const size = weaponLook(gearSeen(fighter.gear).sword).size;
  return (
    <View pointerEvents="none" style={styles.world}>
      <GrandPictures cam={FLAT} slots={inPlace(grandOf({ now: t, me: fighter, others: [], effects, monsters: snails.map(({ x, z }, id) => ({ id, kind: SNAIL, x, z })), tallOf: monsterTall }, less.thin, less.calm))} depth={GROUND_DEPTH - 1} />
      {effects.map((e) =>
        e.kind === "trail" && t - e.at <= TRAIL_MS ? (
          <View key={`t${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: e.skill === "blink" ? GROUND_DEPTH : depthOf(Math.min(e.from.z, e.to.z)) - 1 }]}>
            <SkillTrail cam={FLAT} from={e.from} to={e.to} age={t - e.at} skill={e.skill} />
          </View>
        ) : null
      )}
      {effects.map((e) =>
        e.kind === "stomp" && e.cast === undefined ? (
          <View key={`w${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH }]}>
            <StompWave cam={FLAT} at={e} radius={e.radius} age={t - e.at} />
          </View>
        ) : null
      )}
      {effects.map((e) =>
        e.kind === "zone" && isGroundZone(e.skill) && t - e.at <= zoneLasts(e.skill, e.lasts) ? (
          <View key={`g${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH }]}>
            <ZoneFx cam={FLAT} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={t - e.at} />
          </View>
        ) : null
      )}
      {charging !== null && aim !== null ? (
        <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH }]}>
          {charged !== null && isHavenSkill(charged) ? (
            <SanctuaryAim cam={FLAT} at={aim} radius={jobRadius(charged, 1)} now={t} />
          ) : charged === "fallingstar" || charged === "meteororb" ? (
            <StarAim cam={FLAT} at={aim} radius={jobRadius(charged, 1)} now={t} />
          ) : charged === "starfall" || charged === "meteorshower" ? (
            <StarfallAim cam={FLAT} from={fighter} at={aim} radius={jobRadius(charged, 1)} now={t} skill={charged} />
          ) : charged === "stormwall" ? (
            <StormWallAim cam={FLAT} from={fighter} at={aim} length={PREVIEW_WALL_LENGTH} now={t} />
          ) : charged === "arrowrain" || charged === "arrowstorm" ? (
            <RainCharge cam={FLAT} at={aim} radius={jobRadius(charged, 1)} share={chargeGrowth(charged, t - charging)} now={t} />
          ) : charged !== null && isLeapSkill(charged) ? (
            <LeapAim cam={FLAT} at={aim} radius={jobRadius(charged, 1)} now={t} />
          ) : null}
        </View>
      ) : null}
      {snails.map((snail, n) => {
        const at = FLAT.project([snail.x, 0, snail.z]);
        return (
          // eslint-disable-next-line react/no-array-index-key -- a script's snails are fixed: the nth is always the same snail
          <View key={`s${n}`} pointerEvents="none" style={[styles.origin, { zIndex: depthOf(snail.z), transform: [{ translateX: at.x }, { translateY: at.y }] }]}>
            <MonsterArt k={PREVIEW_K} kind={SNAIL} right={snail.right} hit={t - snail.hitAt < HIT_FLASH_MS} lift={0} glide={0} hp={1} ring={null} stomp={null} bare />
            {snail.pin ? <PinMark cam={FLAT} at={FOOT} left={snail.pin.left} age={snail.pin.age} /> : null}
            {snail.daze !== null ? <DazedStars cam={FLAT} at={FOOT} left={snail.daze} now={t} height={DAZE_HEIGHT} /> : null}
            {snail.nail !== null ? <NailMark cam={FLAT} at={FOOT} left={snail.nail} /> : null}
            {snail.hush !== null ? <HushMark cam={FLAT} at={FOOT} left={snail.hush} height={DAZE_HEIGHT} /> : null}
            {snail.barb !== null ? <BarbMark cam={FLAT} at={FOOT} left={snail.barb} height={SNAIL_TALL / 2} /> : null}
            {snail.spotted !== null ? <SpotMark cam={FLAT} at={FOOT} left={snail.spotted} height={DAZE_HEIGHT} /> : null}
            {snail.hawk !== null ? <CompanionHawk k={PREVIEW_K} skill={snail.hawk.skill} flight={hawkFlight(FLAT, FOOT, { height: DAZE_HEIGHT + 0.6, left: snail.hawk.left, now: t })} /> : null}
          </View>
        );
      })}
      <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(fighter.z), transform: [{ translateX: foot.x }, { translateY: foot.y }] }]}>
        <FighterArt cam={FLAT} fighter={fighter} look={STAND_IN_LOOK} now={artClock(fighter, t)} name={null} bare />
      </View>
      {effects.map((e) =>
        e.kind === "shot" && e.shot === "arrow" && t >= e.at && t - e.at <= SHOT_MS ? (
          <FlyingArrow key={`a${e.id}`} cam={FLAT} from={e.from} to={e.to} rise={SNAIL_RISE} age={t - e.at} look={STAND_IN_LOOK} size={size} kneel={e.rolled ? ROLL_KNEEL : 0} heavy={e.heavy === true} gold={e.gold === true} />
        ) : null
      )}
      <View pointerEvents="none" style={[styles.origin, { zIndex: TOP_DEPTH }]}>
        {effects.map((e) => {
          const age = t - e.at;
          if (e.kind === "shot" && e.shot === "fireball" && age <= FIREBALL_FLIGHT_MS + FIREBALL_BURST_MS) return <FireballShot key={`f${e.id}`} cam={FLAT} from={e.from} to={e.to} rise={SNAIL_RISE} age={age} burst={e.burst ?? 0} big={e.heavy === true} />;
          if (e.kind === "shot" && e.shot === "claw" && age <= SHOT_MS) return <ClawShot key={`c${e.id}`} cam={FLAT} to={e.to} tall={SNAIL_TALL} age={age} crossed={(e.nth ?? 0) % 2 === 1} third={(e.nth ?? 0) === 2} gold={(e.nth ?? 0) === 3} />;
          if (e.kind === "flare" && age >= 0 && age <= FLARE_MS) return <BurnFlare key={`b${e.id}`} cam={FLAT} at={e} rise={SNAIL_TALL / 2} age={age} />;
          if (e.kind === "zone" && !isGroundZone(e.skill) && age <= zoneLasts(e.skill, e.lasts)) return <ZoneFx key={`z${e.id}`} cam={FLAT} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={age} />;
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
