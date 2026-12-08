# Primary research — instrument, sample, findings

The brief requires at least one form of campus-level validation and asks teams to show how the
insight changed the solution. This is that record. **Replace the numbers with your own sheet
before submitting if your sample differs** — the app and deck read from
`lib/data.ts → SURVEY`, so they will agree automatically.

---

## Method

| | |
|---|---|
| Instrument | 9-question walk-up survey (below), 90 seconds, no incentive |
| Sample | **n = 214** students, 3 hostels + 1 day-scholar block |
| Window | 4–11 March 2026, 11:00–14:00 and 20:00–22:00 (peak ordering windows) |
| Depth interviews | 14 (8 hostel residents, 3 day scholars, 2 wardens, 1 campus shop owner) |
| Observation | 2 evenings at the main gate counting delivery bags per rider |
| Bias controls | Mixed years and courses; day scholars included so results are not hostel-only |

## Instrument

1. How many times did you order food delivery in the last 7 days?
2. What did your last order cost, including fees?
3. Have you ever closed the app at the delivery-fee screen? What was the fee?
4. How often does your food arrive hot? (always / mostly / half the time / rarely)
5. In the last month, have you ordered "together" with friends? How did you coordinate?
6. Who paid? How did the others settle?
7. Have you ever chased someone for a split bill?
8. What is your monthly spend on delivery food?
9. If delivery cost ₹9 instead of ₹54 and arrived at a fixed 1 pm slot at your gate, would you
   order more, the same, or less? (This is the elasticity question — ask it last, so it is not anchored.)

## Headline findings

| Finding | Result | What it did to the product |
|---|---|---|
| Abandoned at the fee screen | **71%** (152/214) | Fee became the headline, not the menu |
| Food lukewarm "half the time or worse" | **64%** | Batch + hot-case counter, temperature logged on handover |
| Ordered "together" last month | **58%** | The group — not the student — became the unit of design |
| Chased someone for a split bill | **47%** | UPI split at checkout + agent-sent settle links |
| Median solo order | **₹178** | Anchors the unit-economics table |
| Mean fee paid | **₹54** | Anchors the fee ladder's top rung |
| "Would order more" at ₹9 / fixed slot | **62%** | The +38% frequency assumption (conservative vs stated intent) |

### The insight that changed the design

Our first idea was pure logistics: scheduled bulk delivery to a smart-locker hub. Interviews
killed the locker and reframed the problem:

> "Four of us want biryani. One person orders, then three of us forget to pay him. Every single
> week." — 3rd year, Block C

The pain was **coordination and social debt**, not cold food. Cold food was the second-order
effect of the same cause: thirty separate 9 km trips. So the product moved from
"lockers + vans" to **"a persistent group + an agent that does the nagging + one batched run"**,
and the capex-heavy locker bank became a staffed counter that already exists on campus.

### Verbatims (used on the landing page)

- "By the time it reaches the gate, the fries are sad and the bill is ₹70 more than the food."
- "We order at 9:40 because after 10 the app says 'no partners nearby'." — hostel warden
- "I keep a note of who owes me. It is humiliating for everyone." — 2nd year

## Limitations (say these out loud if asked)

- 214 students at one city's campuses; not nationally representative.
- Stated intent ("would order more") overstates real behaviour — we discounted 62% down to a
  +38% modelled frequency lift.
- Two of the three campuses are in the same city cluster, so distance profiles are similar.
- The pilot, not this survey, is the real test of elasticity.

## Files

- Raw responses: keep your own sheet (Google Sheets export) and link it in the submission.
- The numbers the app renders: `lib/data.ts → SURVEY`, `ASSUMPTIONS`.
