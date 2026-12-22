---
id: fx8-maintenance
title: Maintenance Guide FX-8, rev. 4
revision: 4
---

<!-- page: 1 -->

# Maintenance Guide FX-8

Revision 4

> **Fictional document.** The FX-8 is a fictional narrow-web flexographic press. This guide was written as
> demo content for the RAG Chat UI project. Do not use it to maintain real equipment; follow the manufacturer's
> documentation for your machine.

## About this guide

This guide describes routine maintenance of the FX-8 that trained operators may carry out themselves.
Work on electrical systems, drives and the optional RS-2 register sensor is reserved for service technicians.

Always read the Safety Manual FX-8 before starting any task in this guide. Every procedure here assumes the
press is stopped and locked out as described there.

## Maintenance schedule

| Interval | Task | Page |
| --- | --- | --- |
| After every shift | Clean anilox rollers | 3 |
| After every shift | Clean ink chambers and doctor blades | 5 |
| Every 30 minutes while printing | Check ink viscosity | 7 |
| Weekly | Inspect anilox cells under the loupe | 4 |
| Weekly | Clean dryer air filters | 10 |
| When print shows streaks | Change the doctor blade | 6 |
| Monthly | Ultrasonic deep clean of anilox rollers (service) | 4 |
| Every 2 000 operating hours | General inspection (service) | — |

<!-- page: 2 -->

## Before any maintenance

1. Finish or abort the job and bring the press to a full stop.
2. Lock out the main drive as described in the Safety Manual FX-8, page 3. A stopped press is not a safe press:
   the drive can be restarted from the operator panel unless it is locked out.
3. Switch off the dryers and let them cool for at least 15 minutes before reaching into the web path.
   Dryer hoods stay hot well after the display shows "off".
4. Drain the ink chambers into the return buckets before removing any part of the inking unit.
5. Put on the protective equipment listed for the task in the Safety Manual FX-8, page 4.

## Tools you will need

- Soft brass brush and nylon brush (see Spare Parts List FX-8, page 4)
- Approved cleaning fluid FX-CL2
- 200x inspection loupe
- Torque screwdriver, 2–6 Nm
- Lint-free cloths

Never improvise tools. A screwdriver used as a scraper is the most common cause of damaged anilox rollers
and chamber seals.

<!-- page: 3 -->

## Anilox rollers

The anilox roller meters the ink that reaches the plate. Its surface is a ceramic coating with millions of
laser-engraved cells. The FX-8 ships with rollers between 360 and 1 200 lines per inch; the line screen and
cell volume are engraved on the roller's end face.

### Cleaning after every shift

Anilox rollers must be cleaned after every shift. Dried ink in the cells reduces the volume the roller carries
and shows up as weak, uneven colour on the next job.

Stop the press and lock out the drive before cleaning. Use a soft brass or nylon brush with the approved
cleaning fluid FX-CL2. Work across the roller in short strokes, then rinse with clean water and dry with a
lint-free cloth.

Never use a steel brush: it scores the ceramic surface and ruins the cell structure. A scored roller cannot be
repaired and must be replaced.

Do not use plate wash or solvent on water-based ink residues; it fixes the pigment in the cells instead of
removing it.

<!-- page: 4 -->

### Inspecting the cells

After cleaning, inspect the cells under the 200x loupe. Plugged cells show as dark spots; repeat the cleaning
cycle if more than 5% of cells are plugged. Check at least three places across the width of the roller.

If the cells are still plugged after two cleaning cycles, mark the roller and set it aside for the monthly
ultrasonic deep clean. The deep clean is done by service and is not described in this guide.

### Handling and storage

- Lift anilox rollers only by the journals, never by the engraved surface.
- Store rollers horizontally in the roller rack with the protective sleeve on.
- Never stack rollers or lay them on a bench without a cradle.

### Signs that a roller needs attention

| What you see | Likely cause |
| --- | --- |
| Colour weakens over a long run | Cells filling with dried ink |
| Fine lines across the web | Scored ceramic surface |
| Colour differs between left and right | Uneven doctor blade wear (page 5) |

<!-- page: 5 -->

## Chambered doctor blade

The FX-8 inking unit is a closed chamber with two doctor blades, an upper and a lower blade, held against the
anilox roller. The lower blade wipes excess ink off the roller; the upper blade seals the chamber.

### Blade specification

- Material: hardened carbon steel
- Thickness: 0.15 mm
- Tip: lamella tip, 1.3 mm wide
- Length: cut to the chamber length, 430 mm on the standard 430 mm chamber

### When to change the blade

Change both blades when the print shows streaks or haze in the running direction, when the blade tip is
visibly worn or nicked, and in any case after 40 operating hours. A worn blade lets too much ink through and
wears the anilox roller unevenly.

### Cleaning the chamber

Clean the chamber after every shift together with the anilox roller. Remove dried ink from the end seals; a
leaking end seal is the most frequent cause of ink on the frame.

<!-- page: 6 -->

## Changing the doctor blade

Wear cut-resistant gloves for the whole procedure: a new blade cuts through ordinary work gloves.

1. Stop the press and lock out the drive (Safety Manual FX-8, page 3).
2. Drain the chamber and swing it away from the anilox roller with the release lever.
3. Loosen the clamp screws of the blade holder from the centre outwards.
4. Slide the old blade out sideways and put it straight into the blade disposal box. Never leave used blades
   on the press.
5. Clean the blade seat with a lint-free cloth and FX-CL2.
6. Slide in the new blade with the lamella tip facing the roller.
7. Tighten the clamp screws from the centre outwards to 4 Nm.
8. Replace the end seals if they are worn.
9. Swing the chamber back and set the blade pressure with the pressure knob: the blade should just touch the
   roller, never bend.
10. Run the press at crawl speed for one minute with ink and check the print for streaks.

<!-- page: 7 -->

## Ink

### Viscosity

Ink viscosity decides how much ink transfers and how sharp the dots print. Measure it with a Zahn #2 cup at
the start of every job and every 30 minutes while printing.

| Ink type | Target viscosity (Zahn #2, 23 °C) | Adjust with |
| --- | --- | --- |
| Water-based | 22–28 s | Water, max. 5% of ink volume; above that, the ink supplier's extender |
| Solvent-based | 18–24 s | The solvent blend specified by the ink supplier |
| UV-curing | Not measured with a cup | Ask the ink supplier; do not dilute |

Ink that is too thin spits and bleeds; ink that is too thick dries in the anilox cells and prints weak.

### pH of water-based inks

Keep water-based inks between pH 8.5 and 9.5. Below 8.5 the ink thickens and dries on the roller; above 9.5 it
foams and the print loses gloss. Measure pH together with viscosity.

### Temperature

Measure viscosity at the ink's working temperature. A 5 °C difference changes the reading by about 2 seconds.

<!-- page: 8 -->

## Plates and sleeves

### Mounting plates

Mount plates on sleeves with the cushion mounting tape specified for the job. Soft tape gives cleaner solids;
hard tape gives sharper dots. Mount the plate without trapped air; bubbles print as light spots.

### Sleeves

The FX-8 uses air-mounted sleeves. Set the air supply to 6 bar before sliding a sleeve on or off the mandrel.
Never force a sleeve; if it stops, it is misaligned or the air supply has dropped.

### Cleaning plates

Clean plates after the job with the plate wash recommended by the plate manufacturer and a soft brush. Do not
use FX-CL2 on plates: it is made for ceramic anilox rollers and swells some photopolymer plates.

Dry plates flat, away from daylight, before storing them in their sleeve boxes.

<!-- page: 9 -->

## Impression setting

Impression is the pressure between the anilox roller and the plate, and between the plate and the substrate.
The FX-8 prints best at kiss impression: just enough pressure to transfer the ink completely.

### Setting kiss impression

1. Start the press at crawl speed with ink.
2. Back off both impression settings until the print disappears.
3. Bring the plate towards the substrate in small steps until the solid areas print completely.
4. Bring the anilox roller towards the plate in small steps until fine text prints completely.
5. Note both settings on the job ticket.

### Symptoms of too much impression

| Symptom | What happens |
| --- | --- |
| Dot gain | Dots spread and tones print too dark |
| Halos | A dark outline appears around solids and text |
| Squash | Ink is pushed to the edges of letters |

Too much impression also wears plates and anilox rollers faster.

### Register sensor

Presses with the optional RS-2 register sensor correct register automatically. The RS-2 is set up and
calibrated by service; its calibration is described in the RS-2 service documentation, not in this guide.

<!-- page: 10 -->

## Dryers and web path

### Dryer temperatures

| Substrate | Maximum dryer temperature |
| --- | --- |
| Paper and board | 80 °C |
| PE and PP films | 60 °C |
| Heat-shrink films | 45 °C |

Higher temperatures do not dry water-based ink faster on films; they stretch the film and ruin register.

### Dryer air filters

Clean the dryer air filters weekly. Take them out, blow them through with compressed air from the clean side,
and check for tears. Replace torn filters (Spare Parts List FX-8, page 3).

## Troubleshooting

| Problem | Check first | Page |
| --- | --- | --- |
| Streaks in running direction | Doctor blade wear | 5 |
| Weak colour | Plugged anilox cells, ink viscosity | 4, 7 |
| Spitting or bleeding ink | Ink viscosity too low | 7 |
| Dot gain, halos | Impression too high | 9 |
| Film stretching | Dryer temperature | 10 |
| Ink on the frame | Chamber end seals | 5 |
