import { legalPage } from "@flump/business-details/legal-pages";
import { Linking } from "react-native";
import { sitePage } from "../../navigation/sitePage";
import { Button } from "../Button/Button";

export interface LegalLinksProps {
  marketingOrigin: string;
}

const PAGES = ["privacy", "terms"] as const;

/** The privacy notice and the terms, on the website, under each screen where someone signs in. */
export function LegalLinks({ marketingOrigin }: LegalLinksProps) {
  return PAGES.map((key) => {
    const page = legalPage(key);
    return (
      <Button
        key={key}
        variant="link"
        accessibilityRole="link"
        label={page.title}
        onPress={() => void Linking.openURL(sitePage(marketingOrigin, page.path))}
      />
    );
  });
}
