/**
 * The top bar's Add button's id: where a flow opened from its menu returns focus. In its own module
 * because the button is in every page's first load and `quickActions` (the menu's routes, icons and
 * rules) is not: importing the id from there brought all of it in.
 */
export const ADD_BUTTON_ID = "header-add-button";
