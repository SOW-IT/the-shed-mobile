import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { newFramePacer } from "./framePacer";

const askScreen = (flush: () => void, screens: 1 | 2) => {
  "worklet";
  requestAnimationFrame(() => {
    if (screens === 1) scheduleOnRN(flush);
    else requestAnimationFrame(() => scheduleOnRN(flush));
  });
};

const pacer = newFramePacer((flush, screens) => scheduleOnUI(askScreen, flush, screens));

export const nextFrame = pacer.next;
export const dropFrame = pacer.drop;
export const startFreshPace = pacer.startFresh;
