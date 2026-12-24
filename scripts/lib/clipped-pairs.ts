const words = (list: string) => new Set(list.trim().split(/\s+/));

const LEAD_INS = words(`
  a.m above after although among as at because before below besides both by despite during either even first for from however if
  in instead like next no now on once or otherwise over please since so sorry soon then though to
  today under unless unlike until whatever when whenever wherever whether while with within
  without yes yet
`);

const ALLOWED_SENTENCES: ReadonlyMap<string, string> = new Map([
  ["Less fog, wherever you go.", "the owner's own line for the mobile app, 20 December 2026"],
  [
    "Your retirement target, estimated yearly income in today's prices and housing",
    "a list of three things; the second begins with an adjective the rule reads as a participle",
  ],
]);

const FINITE = words(`
  is are was were am has have had do does did can could will would may might must shall should
  isn't aren't wasn't can't cannot won't doesn't don't didn't it's that's there's you're you'll you've
  we're we'll we've they're i've i'm
  accrues adds affects agrees allows appears applies asks assumes becomes begins belongs brings builds buys changes
  charges checks chooses comes continues costs counts covers decides depends drops earns ends expects falls
  feeds fills finds follows gets gives goes grows happens helps hides holds includes keeps leads
  leaves lets lists lives loads looks lowers makes means moves needs offers opens owns pays prints
  proposes reaches reads receives reduces remembers removes repeats replaces resets returns rises rounds
  runs saves says sends sets shares shows signs sits starts stays stops switches takes tells treats
  turns updates uses wants waits works
  accrue agree always ask call charge check can't claim combine come connects contain contribute count depend differ earn ended fall feed get
  go group include join land mean need owe read renew rise say sees sell show stay support tend total type
  vary work
  added asked became began changed closed came deleted ended expired failed fell found gave grew happened joined
  kept left made moved opened proposed reached removed replaced rose said sent set started stopped took
  went
`);

const NOUNS_TOO = words(`
  changes charge charges check checks claim costs earns fall group lists loads looks mean means need
  needs offers opens prints reads records returns rises set sets shares show shows signs starts
  stay stops support tells total type updates uses work works
`);

const SUBJECTS = words("he i it she they we who you");

const IMPERATIVES = words(`
  add agree allow answer ask bring change check choose close compare connect copy count create decide
  delete describe download edit enter estimate export fill find follow get give go group hide import
  install invite join keep leave let link list log look make manage mark match model move name open
  paste pay pick plan press print put read record remove rename reorder replace reset review save
  search see select send set share show sign split start stop switch take tell track transfer try turn
  type undo update upload use view watch work write
`);

const TAILS = words(`
  across after against all alongside and as at before behind beside between by compared for from however
  in into kept less line made minus month next no not never now off on once one over plus ready
  shown held taken split built spent up
  still under whatever whenever wherever whichever with within without year yours
`);

const AND_TAILS = words("at by for from how in on their to what when where which who with");

const NOT_PARTICIPLES = words(`
  arranged bed borrowing building excluding feed heating housing including investing living need nursing parking red
  renting saving shared spending speed
`);

const REPEATED_OPENERS = words("every one what your");

const POINTERS = words("that these this those");

const RELATIVES = words("how if that they we what when where which who whose you");

const MIN_WORDS = 4;
const MAX_WORDS = 20;
const MANY_FIGURES = 2;
const LIST_ITEM_WORDS = 4;
const SECOND_INSTRUCTION_WORDS = 3;

const bare = (word: string | undefined) =>
  (word ?? "").toLowerCase().replaceAll(/^[("'“‘]+|[)"'”’.,;:?]+$/g, "");

const wordsOf = (text: string) => text.split(/\s+/).filter((w) => /[a-z0-9…]/i.test(w));

const figuresIn = (text: string) => text.match(/\{…\}|£[\d.,]+/g)?.length ?? 0;

const isParticiple = (word: string) =>
  /[a-z]{3,}(?:ed|ing)$/.test(word) && !NOT_PARTICIPLES.has(word);

function isTail(segment: string): boolean {
  const [first, second] = wordsOf(segment).map(bare);
  if (first === "as" && (SUBJECTS.has(second ?? "") || hasMainVerb(segment))) {
    return false;
  }
  return TAILS.has(first ?? "") || isParticiple(first ?? "");
}

function hasMainVerb(segment: string): boolean {
  const found = wordsOf(segment).map(bare);
  const isVerb = (word: string, i: number) =>
    FINITE.has(word) && !(NOUNS_TOO.has(word) && i === found.length - 1);
  const verbAt = found.findIndex((word, i) => isVerb(word, i));
  if (verbAt < 0) {
    return false;
  }
  const relatives = found.filter((w) => RELATIVES.has(w)).length;
  return (
    !found.slice(0, verbAt).some((w) => RELATIVES.has(w)) ||
    found.filter((word, i) => isVerb(word, i)).length > relatives
  );
}

function isWholeSentence(segments: Array<string>, tailAt: number): boolean {
  const [joiner, subject = "", verb = ""] = wordsOf(segments[tailAt] ?? "").map(bare);
  const joined = joiner === "and" && SUBJECTS.has(subject) && FINITE.has(verb);
  return (
    joined ||
    segments.slice(0, tailAt).some((segment) => hasMainVerb(segment)) ||
    (joiner === "and" && hasMainVerb(segments[tailAt] ?? "")) ||
    segments.slice(tailAt + 1).some((segment) => FINITE.has(bare(wordsOf(segment)[0])))
  );
}

function isPlainList(segments: Array<string>, tailAt: number): boolean {
  return (
    tailAt > 1 &&
    tailAt === segments.length - 1 &&
    bare(wordsOf(segments[tailAt] ?? "")[0]) === "and" &&
    segments.slice(0, tailAt).every((segment) => wordsOf(segment).length <= LIST_ITEM_WORDS)
  );
}

const joinsTwoThings = (segment: string) => /\b(?:and|or)\b/.test(segment);

function isRunOfPhrases(segments: Array<string>): boolean {
  const openers = segments.map((segment) => bare(wordsOf(segment)[0]));
  const [opener = ""] = openers;
  return (
    segments.length > 1 &&
    REPEATED_OPENERS.has(opener) &&
    openers.every((word) => word === opener) &&
    !segments.some((segment) => joinsTwoThings(segment)) &&
    (opener === "what" || !segments.some((segment) => hasMainVerb(segment)))
  );
}

function isTwoInstructions(segments: Array<string>): boolean {
  const [first = "", second = ""] = segments.map((segment) => bare(wordsOf(segment)[0]));
  return (
    segments.length === 2 &&
    IMPERATIVES.has(first) &&
    IMPERATIVES.has(second) &&
    wordsOf(segments[1] ?? "").length >= SECOND_INSTRUCTION_WORDS &&
    !joinsTwoThings(segments[1] ?? "")
  );
}

function isClippedInstruction(segments: Array<string>, tailAt: number): boolean {
  const tail = segments[tailAt] ?? "";
  const [joiner = "", next = ""] = wordsOf(tail).map(bare);
  if (joiner === "not" || segments.slice(1, tailAt).some((s) => bare(wordsOf(s)[0]) === "then")) {
    return false;
  }
  if (isParticiple(joiner) && joinsTwoThings(tail) && wordsOf(tail).length <= LIST_ITEM_WORDS) {
    return false;
  }
  return joiner !== "and" || IMPERATIVES.has(next) || AND_TAILS.has(next);
}

function startsWithPointer(text: string): boolean {
  const [first = "", second = ""] = wordsOf(text).map(bare);
  return POINTERS.has(first) && FINITE.has(second);
}

function isClippedClause(clause: string, afterColon: boolean): boolean {
  const text = clause
    .replaceAll(/\([^)]*\)/g, "")
    .replaceAll(/,\s+(?:such as|including|which|who|whose)\s[^,]*,\s+/g, " ")
    .trim();
  const count = wordsOf(text.replaceAll("{…}", "")).length;
  if (count < MIN_WORDS || count > MAX_WORDS) {
    return false;
  }
  if (figuresIn(text) >= MANY_FIGURES || !/[a-z]/.test(text)) {
    return false;
  }
  if (!afterColon && !/^["“'‘]?[A-Z0-9]/.test(text)) {
    return false;
  }
  const segments = text.split(/,\s+/);
  const [opener = ""] = wordsOf(text).map(bare);
  if (LEAD_INS.has(opener) || SUBJECTS.has(opener) || startsWithPointer(text)) {
    return false;
  }
  if (segments.some((segment) => bare(wordsOf(segment)[0]) === "so")) {
    return false;
  }
  if (isRunOfPhrases(segments) || isTwoInstructions(segments)) {
    return true;
  }
  const tailAt = segments.findIndex((segment, i) => i > 0 && isTail(segment));
  if (tailAt < 1) {
    return false;
  }
  if (IMPERATIVES.has(opener)) {
    return isClippedInstruction(segments, tailAt);
  }
  return !isWholeSentence(segments, tailAt) && !isPlainList(segments, tailAt);
}

export function clippedPairs(text: string): Array<string> {
  const clauses = text.split(/(?<=[.:?!])\s+/);
  return clauses.filter(
    (clause, i) =>
      !ALLOWED_SENTENCES.has(clause) && isClippedClause(clause, /:$/.test(clauses[i - 1] ?? "")),
  );
}
