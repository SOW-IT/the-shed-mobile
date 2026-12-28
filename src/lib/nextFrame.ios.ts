import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { newFramePacer } from "./framePacer";

const askScreen = (flush: () => void) => {
  "worklet";
  requestAnimationFrame(() => {
    scheduleOnRN(flush);
  });
};

const pacer = newFramePacer((flush) => scheduleOnUI(askScreen, flush));

export const nextFrame = pacer.next;
export const dropFrame = pacer.drop;
