type SpokenState = {
  /** A checkbox, radio or switch that is on. */
  checked?: boolean;
  /** A button that has its list or details open. */
  expanded?: boolean;
  /** The open tab. */
  selected?: boolean;
  /** A button that is the current choice. Browsers only allow "selected" on tabs and options. */
  pressed?: boolean;
  disabled?: boolean;
};

/** Says a control's state to screen readers on phones and in browsers: react-native-web ignores `accessibilityState`. */
export const spokenState = ({ pressed, ...state }: SpokenState) => ({
  accessibilityState: pressed === undefined ? state : { ...state, selected: pressed },
  "aria-checked": state.checked,
  "aria-expanded": state.expanded,
  "aria-selected": state.selected,
  "aria-pressed": pressed,
});
