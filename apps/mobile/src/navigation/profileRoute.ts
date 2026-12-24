import { router } from "expo-router";

export const BIRTH_YEAR_FOCUS = "birth-year";

export const openBirthYear = () =>
  router.push({ pathname: "/profile", params: { focus: BIRTH_YEAR_FOCUS } });
