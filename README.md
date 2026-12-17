# StepWise 🪜

**Turn an overwhelming assignment into calm, doable steps.**

StepWise is a free web app for students with **ADHD, dyslexia, autism and other learning differences**, and for anyone who freezes when they look at a long homework task. Paste what the teacher wrote; StepWise breaks it into small steps, estimates how long each one takes, and helps you do them one at a time.

**Live app:** https://asthhh.github.io/stepwise/

Built for **Hack4Service: AccessHack 2026**.

---

## The problem

A typical assignment is one dense paragraph: read pages, answer questions, write a summary, bring something, submit by a date. For many neurodivergent students the hard part is not the content. It is the **executive-function load**: working out where to start, holding several instructions in memory, judging how long things take ("time blindness"), and reading dense text. That is where they fall behind, even when they know the material.

Most planners assume you can already split a task into steps. StepWise does that first step for you.

## What it does

| Feature | Why it matters |
|---|---|
| **Paste → steps.** One click turns an assignment into a numbered checklist; compound sentences ("read… and answer… then write…") become separate steps. | Removes the "where do I start?" freeze. |
| **Time estimates** for every step (pages × 3 min, questions × 3 min, words ÷ 10, …), always shown as "about". | Helps with time blindness without pressure. |
| **Deadlines and "What you need"** are pulled out of the text and shown separately. | Nothing important is buried in a paragraph. |
| **Focus mode:** one step on screen, a calm optional timer, the next step previewed. | Fewer things on screen, less overwhelm. |
| **"I'm stuck"** breaks a step into tiny starter actions ("write one messy sentence"), or splits a list inside the step. | Lowers the cost of starting. |
| **2-minute break** with a slow breathing guide. | A planned break instead of an escape. |
| **Read aloud** with word-by-word highlighting, adjustable speed and voice. | Supports dyslexia and auditory learners. |
| **Reading comfort:** Atkinson Hyperlegible or OpenDyslexic font, text size, line, letter and word spacing, cream / blue / green / dark backgrounds, high contrast, a **reading ruler** that follows the pointer, optional bold action word. | Every student reads differently, so every setting is theirs to choose. |
| **English, Russian and Kazakh**, both the interface and the step engine. | Built in Kazakhstan, where classes run in all three languages. |
| **Print my checklist.** | Works on paper too. |

## Designed for autonomy and privacy

- **Nothing leaves the device.** The step engine runs in the browser; there is no server, no account, no analytics and no AI API. Text, plan and settings are stored only in the browser's local storage.
- **The student stays in control.** Every step can be edited, removed or added; the timer is optional and never alarms; there is no sound, no flashing and no streaks or "you failed" messages.
- **Calm by default.** Soft colours, generous spacing, large tap targets (44 px+), and motion is turned off when the system asks for reduced motion or the student switches it off.
- Reading settings follow common dyslexia-friendly guidance: sans-serif fonts, larger line spacing, off-white or pastel backgrounds, no italics or justified text.

## Accessibility testing

- **axe-core 4.14** (WCAG 2.0/2.1/2.2 A + AA and best-practice rules): **0 violations** on the plan, focus, break and settings screens in **all 7 colour modes** (white, cream, blue, green, dark, high contrast, dark high contrast).
- **Keyboard only:** every control is reachable with Tab, checkboxes toggle with Space, focus moves to the step in focus mode, **Space** starts/pauses the timer and **Esc** goes back, and focus returns to where you were.
- Screen readers: real headings, labelled controls, a labelled progress bar, live announcements ("2 of 4 steps done"), `lang` set on every step so voices pronounce Russian and Kazakh correctly.

## How the step engine works

`js/engine.js` is a small rule-based NLP engine with no dependencies:

1. **Sentence splitting** that keeps abbreviations ("p.", "e.g.", "стр.", "т.е.") and decimals intact, and treats bulleted or numbered lines as separate units.
2. **Instruction detection:** English imperatives ("read", "write", "solve", …) or phrases like "you need to"; Russian imperatives and infinitives by stem ("прочит-", "реши-", "сда-"); Kazakh verb stems with imperative endings (-ңдар/-ңдер/-ыңыз…), because Kazakh puts the verb at the end. Nouns like "тапсырма" are excluded.
3. **Compound splitting** at connectors ("and then", "затем", "және", "содан кейін") only when both sides are instructions, so "compare cats and dogs" stays one step.
4. **Kinds** (read, write, solve, learn, create, hand in, check) choose the icon, the time estimate and the "I'm stuck" templates.
5. **Deadlines, materials and notes:** dates and weekdays in three languages (page numbers like "p. 12.5" are ignored); "bring…"/"принесите…"/"…әкеліңдер" become "What you need"; other sentences become notes on the step they follow.

A rule-based engine was a deliberate choice: it is **private** (no text sent to an AI service), **free** (no API key), **instant**, works **offline**, and every result can be explained to the student.

## Run it

No build step. Serve the folder with any static server:

```bash
python -m http.server 8000
# open http://localhost:8000
```

Tests (Node 18+):

```bash
node --test
```

15 tests cover sentence splitting, instruction detection in all three languages, compound splitting, time estimates, deadlines, materials, "I'm stuck" and that all three languages have the same interface strings.

## Tech

Plain HTML, CSS and JavaScript (ES modules), Web Speech API, `localStorage`, hosted on GitHub Pages. Fonts: [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) (Braille Institute) and [OpenDyslexic](https://opendyslexic.org), both under the SIL Open Font License (see `assets/fonts/`). Accessibility testing with axe-core and Playwright.

## AI disclosure

I used Claude (Anthropic) as an AI coding assistant while building StepWise. I reviewed and tested the code and can explain every part of it. The app itself uses no AI service.

## License

MIT © 2026 Asadulla Yarulin
