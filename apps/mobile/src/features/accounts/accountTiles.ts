/**
 * The accounts list's stamp tiles, as web's `AccountsGroupList`: each row's glyph and tone by the
 * account's type (web's `TYPE_ICON` and `TYPE_DOMAIN`, through `ICON_TILE_DOMAIN_TONE`), and each
 * group's header tile. Under "What you owe" every debt shares the debt apricot; the home itself
 * keeps the mortgage teal. Plain data: the tiles are decorative and hidden from a screen reader.
 */
import type { IconName } from "../../components/Icon/iconNames";
import type { IconTileTone } from "../../components/IconTile/IconTile.styles";

export interface AccountTile {
  name: IconName;
  tone: IconTileTone;
}

/** Web's domains for the stored types, as tones: savings sage, pension sky, mortgage teal, debt apricot. */
const TYPE_TILE: Readonly<Record<string, AccountTile>> = {
  Current: { name: "wallet", tone: "sage" },
  Saving: { name: "piggy-bank", tone: "sage" },
  Investment: { name: "chart-line", tone: "sage" },
  Pension: { name: "shield-check", tone: "sky" },
  Property: { name: "house", tone: "teal" },
  Owed: { name: "users", tone: "sage" },
  Mortgage: { name: "house", tone: "apricot" },
  "Credit Card": { name: "credit-card", tone: "apricot" },
  Loan: { name: "hand-coins", tone: "apricot" },
  "Student Loan": { name: "hand-coins", tone: "apricot" },
};

/** An unknown type (a later backend's) takes web's fallback: the wallet in the net worth teal. */
const FALLBACK_TILE: AccountTile = { name: "wallet", tone: "teal" };

export const accountTypeTile = (type: string): AccountTile => TYPE_TILE[type] ?? FALLBACK_TILE;

/** The groups' header tiles: web's Wallet (accounts), CreditCard (debt), Sprout and EyeOff (the page's ink). */
export const GROUP_TILE = {
  own: { name: "wallet", tone: "accent" },
  owe: { name: "credit-card", tone: "apricot" },
  children: { name: "sprout", tone: "accent" },
  notCounted: { name: "eye-off", tone: "accent" },
} as const satisfies Record<string, AccountTile>;

/** Account page and history sections: web's History and ChartLine tiles in the accounts ink. */
export const HISTORY_TILE: AccountTile = { name: "history", tone: "accent" };
export const CHART_TILE: AccountTile = { name: "chart-line", tone: "accent" };
