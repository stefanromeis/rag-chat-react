# FX-8 demo documents

The document set behind the live demo: three manuals for the **FX-8, a fictional narrow-web flexographic
press**. They were written for this project, so they can be hosted publicly. They are built so that every state
of the chat (a cited answer, an answer from two documents, a step-by-step procedure, a highlighted warning, "not
found" and a near miss) has an obvious question that triggers it.

> Everything here is fictional demo content: the press, the procedures, the values and the part numbers. It is
> not safety or maintenance guidance for any real machine.

| File | Document | Pages |
| --- | --- | --- |
| [`maintenance-guide.md`](maintenance-guide.md) | Maintenance Guide FX-8, rev. 4 | 10 |
| [`safety-manual.md`](safety-manual.md) | Safety Manual FX-8 | 6 |
| [`spare-parts-list.md`](spare-parts-list.md) | Spare Parts List FX-8 | 4 |

## Format

Each file starts with a header block (`id`, `title`, `revision`) and marks page breaks with
`<!-- page: N -->`. Ingestion splits on those markers, so every passage keeps its document id, title and
page number. The chat needs those for the "p. 41" chips and the "Open page" link. Chunk within a page, never
across a page break.

## Demo questions and where the answers are

| What it shows in the UI | Question | Answer lives in |
| --- | --- | --- |
| Cited answer, several citations | How do I clean the anilox roller? | Maintenance p. 3 (+ p. 2, p. 4) |
| Answer from two documents | What protective gear do I need when cleaning? | Safety p. 4, Maintenance p. 3 |
| Numbered procedure, cited per step | How do I change the doctor blade? | Maintenance p. 6 (+ p. 5), Safety p. 3–4 |
| Highlighted warning | Can I use a steel brush on the anilox? | Maintenance p. 3, Parts p. 4 |
| Table-like values | What viscosity should water-based ink have? | Maintenance p. 7 |
| Lookup across documents | What's the part number for a new doctor blade? | Parts p. 2, Maintenance p. 5 |
| Short factual answer | What happens when I press an emergency stop? | Safety p. 2 |
| **Not found** | What does the warranty cover? | Nowhere, on purpose |
| **Near miss** (related passages, no answer) | How do I calibrate the register sensor? | Only Maintenance p. 9: "set up and calibrated by service … not in this guide" |

The first four make good suggested questions for the empty state. The last two must lead to "Not found in your
documents": a backend that answers them from general knowledge is not grounded.

## Deliberate gaps

These topics are left out on purpose, so the "not found" state can be shown and tested:

- warranty and guarantee terms
- prices and delivery times (Parts p. 1 only says "your dealer confirms both")
- calibration of the RS-2 register sensor
- the ultrasonic deep-clean procedure (service only)
- electrical work and drive maintenance

## Consistency rules for edits

The documents cross-reference each other by page ("Safety Manual FX-8, page 3"). If you move content to another
page, update every reference and the table above. Values that appear in more than one document must match:

| Fact | Where |
| --- | --- |
| Doctor blade 0.15 mm, lamella tip 1.3 mm, 430 mm | Maintenance p. 5, Parts p. 2 |
| Brass or nylon brush, never steel | Maintenance p. 3, Parts p. 4 |
| Cleaning fluid FX-CL2 | Maintenance p. 2, p. 3, p. 6, p. 8; Safety p. 5; Parts p. 4 |
| 200x loupe | Maintenance p. 2, p. 4; Parts p. 4 |
| Torque screwdriver 2–6 Nm, clamp screws 4 Nm | Maintenance p. 2, p. 6; Parts p. 4 |
| Lockout on page 3, protective equipment on page 4 | Safety; referenced from Maintenance p. 2, p. 6 |
