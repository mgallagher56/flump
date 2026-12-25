import { BusinessDates } from "../components/BusinessDates/BusinessDates";
import type { BusinessPageBody } from "../pageBody";

export const datesBody: BusinessPageBody = (kit) => (
  <BusinessDates
    addDate={kit.adds.date}
    dates={kit.dates}
    today={kit.today}
    onDone={kit.forms.finish}
    onOpen={(item) => kit.forms.edit({ of: "date", item })}
    onStart={(starter) => kit.forms.add("date", starter)}
  />
);
