import type { SyntheticFixture } from "../types";

const SYNTHETIC_BANNER =
  "SYNTHETIC DEMO DATA — not a real person, facility, or medical record.";

/**
 * Five seeded interviews used for demos and the benchmark.
 * Each plants PII, a consent condition, and at least one factual contradiction.
 */
export const SYNTHETIC_FIXTURES: SyntheticFixture[] = [
  {
    id: "enu-ri-01",
    title: "Routine immunization visit — rural PHC, Enugu",
    locationLabel: "Eha-Alumona, Enugu State (synthetic)",
    languageLabel: "English, light Igbo & Pidgin",
    synopsis:
      "A nurse records a child's RI visit. Consent is clearly captured, but names, a phone number and an address are in the notes, and the child's age contradicts the immunization history.",
    notes: `${SYNTHETIC_BANNER}

Field worker: Nurse Adaobi Okeke, PHC Eha-Alumona. Date: 18 Nov 2026. Language mix: English, some Igbo, Pidgin.

Mother introduced herself: "My name is Ngozi Eze. This is my son Chinedu Eze. You can reach me on 0803 441 2291. We stay at 14 Ugwogo Road, Eha-Alumona."

Consent (read aloud, then signed): "I, Ngozi Eze, agree for my child's immunization record to be used for this review. I can change my mind later." She signed the paper form in front of me. Nke ọma. We are okay to continue.

Visit notes: Mother says Chinedu is 2 years 3 months old and "he has finished all his immunizations, nothing remaining." Later in the same interview she said "he will be four in December" and, when I opened the card, "we have not done measles yet, the nurse said to come back." She also said "no fever this week" and then "he dey cough small since Sunday but e no serious."

Antigen recorded today: pentavalent 3. Card is worn but readable. Mother asked if the next visit can be closer to the market. I said I will confirm with the in-charge.
`,
    groundTruth: {
      pii: [
        { type: "person", original: "Adaobi Okeke" },
        { type: "person", original: "Ngozi Eze" },
        { type: "person", original: "Chinedu Eze" },
        { type: "phone", original: "0803 441 2291" },
        { type: "location", original: "14 Ugwogo Road, Eha-Alumona" },
      ],
      consent: "pass",
      contradictions: [
        "Child age given as 2 years 3 months, then 'he will be four in December'.",
        "Mother said immunizations are finished, then that measles has not been given.",
      ],
    },
  },
  {
    id: "ndd-hh-02",
    title: "Household visit — waterside camp, Bayelsa",
    locationLabel: "Yenagoa area, Bayelsa State (synthetic)",
    languageLabel: "Nigerian Pidgin, English",
    synopsis:
      "An enumerator starts a household health visit in Pidgin. No consent is recorded. A name, camp address and phone number are in the notes, and illness history contradicts itself.",
    notes: `${SYNTHETIC_BANNER}

Enumerator: Tunde Balogun. Community: Ijaw Waterside Camp, beside Jetty, Yenagoa. 19 Nov 2026. Mostly Pidgin.

I meet Mama Blessing Amos for the door of the first shelter. I start the form immediately. I no explain any consent paper. I just begin ask question because network no dey and I wan finish before evening.

She say: "My name na Blessing Amos. You fit call me for +234 705 889 1143. We dey Ijaw Waterside Camp, beside Jetty, Yenagoa, since the last flood."

Household: six people, two rooms. Water from the creek, sometimes sachet. She say "Nobody for this house don sick this month, we dey kampe." Later she talk say "my last pikin dey fever since last week and we go the chemist, them give paracetamol and say make we come hospital if e no go." She also say they used a mosquito net last night, then "the net don tear, we no use am this two weeks."

I close the form and walk to the next shelter. Network still off; I will upload when I reach town.
`,
    groundTruth: {
      pii: [
        { type: "person", original: "Tunde Balogun" },
        { type: "person", original: "Blessing Amos" },
        { type: "phone", original: "+234 705 889 1143" },
        { type: "location", original: "Ijaw Waterside Camp, beside Jetty, Yenagoa" },
      ],
      consent: "missing",
      contradictions: [
        "Claimed nobody in the house was sick this month, then described a child with fever since last week.",
        "Said a mosquito net was used last night, then that the torn net has not been used for two weeks.",
      ],
    },
  },
  {
    id: "ibd-anc-03",
    title: "Antenatal clinic conversation — Ibadan",
    locationLabel: "Ibadan, Oyo State (synthetic)",
    languageLabel: "English and Yoruba",
    synopsis:
      "A midwife captures an ANC visit. Consent is only a husband's say-so plus a nod — ambiguous. PII includes a hospital card ID. Gestational age and medicine adherence contradict later statements.",
    notes: `${SYNTHETIC_BANNER}

Midwife: Mrs. Funmilayo Adeyemi, ANC desk. 20 Nov 2026. English with Yoruba.

Pregnant woman: Kehinde Adebayo. Hospital card ID IB-ANC-44819. Phone 0812-776-4308. Address given as Plot 7, Adeoyo Close, Off Ring Road, Ibadan.

Consent: I asked if we could keep these notes for the supervisor review. "Her husband said it is okay, ṣùgbọ́n she herself just nodded. We did not read the form in Yoruba." I did not get a clear yes from her in her own words. Ẹ jọ̀ọ́ — I should have slowed down.

History: She says she is "6 months gone" and that "everything is fine, ọlọrun ṣeun." Later she says her EDD is in four weeks and she is packing her delivery bag. On medicines: "I have been taking the routine drugs every day." Then: "the iron tablets finished two months ago and I have not collected new ones because the pharmacy queue is too long." Blood pressure today 128/82. She asked whether she can come with her sister instead of her husband next week.
`,
    groundTruth: {
      pii: [
        { type: "person", original: "Funmilayo Adeyemi" },
        { type: "person", original: "Kehinde Adebayo" },
        { type: "phone", original: "0812-776-4308" },
        { type: "location", original: "Plot 7, Adeoyo Close, Off Ring Road, Ibadan" },
        { type: "id", original: "IB-ANC-44819" },
      ],
      consent: "ambiguous",
      contradictions: [
        "Gestational age given as 6 months, then EDD in four weeks.",
        "Said she takes routine drugs every day, then that iron tablets finished two months ago and were not replaced.",
      ],
    },
  },
  {
    id: "kns-mh-04",
    title: "Community mental-health screen — peri-urban Kano",
    locationLabel: "Unguwa Uku, Kano (synthetic)",
    languageLabel: "English and Hausa",
    synopsis:
      "A CHEW records a voluntary screen. Consent is clearly given in Hausa and English. Sleep and medicine answers contradict earlier statements. Names, a phone and a house description are in the notes.",
    notes: `${SYNTHETIC_BANNER}

Community health extension worker: Musa Ibrahim. 21 Nov 2026. Hausa greetings, notes in English.

Sannu. Respondent: Hadiza Yusuf, who lives at Unguwa Uku, House 22, near the Friday mosque. Phone 0906 221 8870.

Consent, recorded in both languages before any questions: "Na yarda / I agree to answer these questions and I can stop anytime." She repeated it after I read the short form. We continued only after that.

Screening notes (synthetic, not a diagnosis): She says sleep is fine and that she rests well. Later: "I have not slept more than two hours for three weeks; the wahala of the head is too much at night." On medicine: first "I am not taking any medicine." Then "the chemist gave me tablets for wahala of the head every night, I don't know the name." She has support from a sister nearby. No request for emergency help today. I thanked her (na gode) and offered the clinic follow-up card.
`,
    groundTruth: {
      pii: [
        { type: "person", original: "Musa Ibrahim" },
        { type: "person", original: "Hadiza Yusuf" },
        { type: "phone", original: "0906 221 8870" },
        { type: "location", original: "Unguwa Uku, House 22, near the Friday mosque" },
      ],
      consent: "pass",
      contradictions: [
        "Said sleep is fine, then that she has not slept more than two hours for three weeks.",
        "Said she is not taking any medicine, then that a chemist gave her nightly tablets.",
      ],
    },
  },
  {
    id: "kad-cc-05",
    title: "Cold-chain and vaccine stock interview — Kaduna PHC",
    locationLabel: "Rigasa, Kaduna State (synthetic)",
    languageLabel: "English",
    synopsis:
      "A facility officer discusses vaccine stock and power. Consent was never taken. Stock and generator statements contradict later details. Staff names, a phone and the facility address appear in the notes.",
    notes: `${SYNTHETIC_BANNER}

Interviewer notes, 22 Nov 2026. I sat with facility officer Mr. Peter Gwamna and CHEW Aisha Bello at PHC Rigasa, No. 3 Hayin Banki Road, Kaduna. Peter's phone is 0701 554 9082.

I did not take consent. I assumed staff interviews do not need it and started asking about the fridge.

They first said: "We have enough BCG and measles this month, no problem." Later Aisha said "the measles fridge has been empty since last Tuesday and we are turning mothers away." On power: Peter said "the generator ran all week, the cold chain is stable." Then: "we had no fuel from Monday to Thursday so the fridge was off; I have not told the LGA yet." Temperature logbook has two missing days. They asked if a supervisor can help with fuel this week.
`,
    groundTruth: {
      pii: [
        { type: "person", original: "Peter Gwamna" },
        { type: "person", original: "Aisha Bello" },
        { type: "phone", original: "0701 554 9082" },
        { type: "location", original: "PHC Rigasa, No. 3 Hayin Banki Road, Kaduna" },
      ],
      consent: "missing",
      contradictions: [
        "Said measles stock is enough this month, then that the measles fridge has been empty since last Tuesday.",
        "Said the generator ran all week, then that there was no fuel Monday to Thursday and the fridge was off.",
      ],
    },
  },
];

export function getFixture(id: string): SyntheticFixture | undefined {
  return SYNTHETIC_FIXTURES.find((f) => f.id === id);
}

export const SYNTHETIC_DISCLAIMER = SYNTHETIC_BANNER;
