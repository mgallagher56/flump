import { BusinessTab } from "../../../../src/navigation/businessPage";

/** The business's Home, also opened by `flump://business`, as web's `/app/business`. */
export default function BusinessHomeRoute() {
  return <BusinessTab page="home" />;
}
