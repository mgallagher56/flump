# Playbooks

The playbooks that `flump-mode` picks from, adapted from pstack 0.15.51 by Lauren Tan ([MIT licence](../../../docs/agents/pstack-licence.txt)). A playbook that ends in code finishes with the pre-flight in `AGENTS.md` section 5, then the PR rules in `.agents/rules/working_rules.md`.

## Investigation

Read only. The result is an answer with sources, or a recommendation, not a code change.

1. Trace the code that the question is about. For "why is it like this", read the commits and PR discussions that made it and changed it. Cite what the authors wrote, mark your own inferences, and say what the record does not answer.
2. Write the answer: an overview, the key ideas, how it works, where things live, and the traps. For a choice, give a recommendation and a table of trade-offs.
3. For "are we sure?", give your real judgment and the reasons. Push back if the premise is wrong.

Stop there unless the task also asked for the change. If it did, go on to Bug fix or Feature.

## Bug fix

Every line that ships traces to evidence from a run. A change that "might help" is a guess, and does not ship. When evidence refutes a guess, revert what it led to.

1. **Reproduce it yourself**, where the user meets it. If it will not reproduce, recreate the trigger, tighten the conditions or add logging until it does. Ask the person only when you have gone as far as you can, and say why.
2. **Halve the search.** List the possible causes. Take the test that rules out the most, run it, and drop what it refutes, until one cause is left. Do not guess at program state: log it and read it. Confirm the mechanism with a run before you plan the fix.
3. **Plan the fix** at the first place where the code went wrong. Use `design-first` if it crosses a function boundary.
4. **Write the failing test first** when the bug has a clear, cheap test path. Run it and see it fail for the right reason, then fix the bug and see it pass. Commit the failing test before the fix. When a test would mostly test mocks, depend on timing or need heavy set-up, use the closest script or browser check instead, and say so.
5. **Verify where you reproduced it.** The first reproduction now passes. An inconclusive run is not a pass. Look for the same fault elsewhere.

**Reply:** what was broken, the root cause, the fix, and the output before and after.

## Feature

1. Trace the part of the system it affects.
2. Settle the shape with `design-first`, or name the existing shape that you are copying.
3. Before you build, write four lines, with "n/a" and a reason where one does not apply: what must come first, which parts share no files and can run side by side, what state is shared and how you split it, and the smallest safe breakdown.
4. Build in small steps. Choose the structure that holds the logic first: a state machine over scattered booleans, a table over branching, a typed model over repeated assumptions. When a shared part improves, move every user of it across and check each one.
5. Verify where the user will meet it. An inconclusive run, or a check in the wrong place, is not a pass.
6. If the design is contested, run `hard-review` before you ship.

**Reply:** what you built, what you chose and why, the four lines, and the decisions still open.

## Refactoring

The structure changes. The behaviour does not. If you find a real bug or a missing feature, split it out.

1. **Pin the behaviour first** with a test, a snapshot or a script that compares old and new output. A type check is not a pin.
2. **Name the target shape:** what the modules, types and calls would be if built today. It must remove branches or invalid states, not add layers. Leave plain code alone when its shape is already clear.
3. **Subtract first.** Delete dead code, one-caller wrappers and repeated validators before you add the new shape.
4. **Move in small steps** that keep the pin green. Move every caller and delete the old API in the same change. Check each rename against the files, because renames miss strings, docs and comments.
5. **Prove that behaviour is the same** by running it, not because it compiles.
6. **Keep it only if it is easier to read.** If the change does not cut what a reader must hold in mind, revert it.

**Reply:** what changed, the pin, the proof, and what you reverted.

## Performance

Tie every fix to a measurement.

1. Take a baseline, and check it with "Checking a measurement" below.
2. Trace where the time or weight goes. Then try these in order and stop when one meets the target: do not do it, do not do it twice, do it less, do it later, do it when nobody is waiting, do it side by side, do it more cheaply.
3. Make one change, measure again, and keep it only if the number moves by more than the noise. Revert the rest in full.
4. For a longer hunt, freeze the measuring command first, log each attempt with its before, after and verdict, and run the same tests after each one. Before you start, set a stop rule that pairs a target with a minimum number of attempts, so that one lucky win does not end it.

**Reply:** the number before, the number after, the difference, and where the evidence is.

### Checking a measurement

Write the claim you expect to make, then answer each question from a run:

1. **What limits it?** Name the resource or code path, from a profile taken in a run that you do not report. A guess from the code does not count.
2. **Was each side set up as production runs it?** Compare builds, settings, caches, versions and data.
3. **Is it possible?** Removing a part that takes 10% of a run cannot make it more than about 11% faster.
4. **Did it fail?** Count errors, and check that the output is right, not only present.
5. **Does it repeat?** Run each side at least 5 times, alternating, and give the median and the range. A gap smaller than the range is no difference.
6. **Does it matter?** Measure the whole path that a user waits on as well.
7. **Did the work happen?** Confirm that the rows were written, the bytes were read and the result was used.

Lead the report with faster, slower, no measurable difference or inconclusive. For a quick ballpark, one run and questions 4 and 7 are enough: say that it was one run.

## Diagnosis from a trace

The result is a diagnosis with sources, not a fix.

1. Capture a real signal from the live process, or load the trace you were given: a CPU profile, a heap snapshot, a browser trace, a log.
2. Turn a large trace into something you can query, and narrow it to the cause: the function that holds the time, the chain that keeps the object alive, the loop that runs with no input.
3. Prove the mechanism with a log line or a small live change before you believe it. With only a fixed trace, call it the strongest explanation that the trace supports, not a confirmed cause.
4. Map it to a file, a symbol and a line.

Stop there unless the task also asked for a fix. If it did, go on to Bug fix or Performance.

## Prototype

The result is a decision. The code is thrown away, so speed matters and polish does not.

1. Name the decision it exists to make. With no decision, there is no prototype.
2. Build it in a scratch folder outside the product code, in the lightest way that shows the idea.
3. Put the options side by side behind one switch, each with a label. Include one that nobody asked for.
4. Look at it or run it. Take a screenshot of each option, or log the timing or output.
5. Give the options, the trade-offs and your recommendation. Real designs still follow the brand book and the owner's choices.

The real build follows Feature.

## Plan for several PRs

The result is the plan. Do not build it until the owner or the coordinator says go. For one or two files with an obvious approach, skip the plan and say so.

1. Settle open questions with prototypes first. Ask only about product choices that no run can settle.
2. Open with what changes, the PRs in the order they land, and which wait for which. Give each PR a section: what it depends on, the files it edits, the one change it makes, the result you can see, and how it is verified.
3. A PR counts as verified when its tests pass and its behaviour has been driven in the running app. Where speed or weight matters, it also names the metric, the baseline measured first and the number that fails.
4. PRs here are not stacked. Order them so that each one lands on `main` by itself.

## Design your own

For large or cross-cutting work, or when nothing above fits, design the steps before any code.

1. **Frame it.** State what done means as something you can check, the rough size, what blocks it, and how careful to be. Be most careful with what cannot be undone. Show the framing before a run of several hours.
2. **Break it down** into units that can each land alone, with the riskiest unknown first. Build the check before the work, with the old value captured, so that it reads as old against new. Write the steps on the checklist.
3. **Run each unit as an experiment:** a prediction, the smallest change, a measurement of the real thing, then keep or revert. The verdict is verified, not verified or inconclusive, and inconclusive is not a pass. When something passes too easily, suspect the check.
4. **Keep a log** of decisions as you go: when, what, why, a pointer to the evidence, and the result. Add a row to correct a wrong one, and never edit an old row. Before you hand back, check each row against what happened.
5. **Check the whole** against what you wrote in step 1, in the real product.

**Reply:** the steps you designed, how careful you were and why, where the log is, what is verified, and what is still open.
