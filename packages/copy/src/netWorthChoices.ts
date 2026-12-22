/**
 * The words for the net worth choices: web's Settings and Home dialog, and the phone's Profile
 * settings. Its own small file, since web's Home reads them and should not load Settings' words.
 */
export const NET_WORTH_CHOICES = {
  title: "What counts in your net worth",
  countProperty: "Count property you own, less the mortgage on it",
  countStudentLoan: "Count your student loan as a debt",
  countPension: "Count your pensions in what you own",
  helper:
    "Other debts, including loans secured on your home, always count. Changes are saved straight away.",
} as const;
