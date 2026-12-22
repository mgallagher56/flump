/**
 * The "Help with living costs" note at the foot of Budget, read by web and the phone. Fixed wording
 * (copy guide 7.3, advice policy R3): the same for everyone in the UK, never triggered by figures
 * (R4). GOV.UK is the only service named, and adding, removing or rewording a line is the owner's.
 */
export const LIVING_COSTS_HELP = {
  /** The guide's own title. */
  title: "Help with living costs",
  lead: "GOV.UK has pages on benefits and help with bills. Flump does not check who can get them.",
  nations: "Some help is different in Scotland, Wales and Northern Ireland.",
  links: [
    {
      label: "Find a benefits calculator on GOV.UK",
      url: "https://www.gov.uk/benefits-calculators",
    },
    {
      label: "Read about Council Tax Reduction on GOV.UK",
      url: "https://www.gov.uk/apply-council-tax-reduction",
    },
  ],
  guide: { label: "Read the guide: Help with living costs", slug: "help-with-living-costs" },
} as const;
