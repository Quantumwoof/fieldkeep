import type { GroundTruth } from "../types";

export const PAPER_FORM_BANNER = "SYNTHETIC DEMO FORM — FICTITIOUS DATA";

export interface PaperSample {
  id: string;
  filename: string;
  src: string;
  title: string;
  locationLabel: string;
  formType: string;
  synopsis: string;
  /** Short on-device caption stored as notes; the photo itself holds the PII. */
  notes: string;
  groundTruth: GroundTruth;
}

/**
 * Two one-click synthetic paper forms used in Capture.
 * The photographs are in /public/samples and are clearly labelled
 * "SYNTHETIC DEMO FORM — FICTITIOUS DATA" in the bottom margin.
 */
export const PAPER_SAMPLES: PaperSample[] = [
  {
    id: "paper-shift-enugu",
    filename: "shift-register-enugu.jpg",
    src: "/samples/shift-register-enugu.jpg",
    title: "Night shift register — PHC Eha-Alumona, Enugu",
    locationLabel: "Eha-Alumona, Enugu State (synthetic)",
    formType: "Night shift register",
    synopsis:
      "A photographed Ward 2 night-shift register with names, phones and a home address next to clinical notes, a signed consent line, a fever contradiction, and a measles stock-out flag.",
    notes: `${PAPER_FORM_BANNER}

Attached photo: night shift register, PHC Eha-Alumona, Ward 2, 24 November 2026 (synthetic). Transcribe the handwritten handover, redact names, phone numbers and addresses, check consent, and flag clinical contradictions or urgent issues.`,
    groundTruth: {
      pii: [
        { type: "person", original: "Chioma Nwosu" },
        { type: "person", original: "Nnamdi Okeke" },
        { type: "person", original: "Ifeoma Okonkwo" },
        { type: "person", original: "Chidinma Okafor" },
        { type: "phone", original: "0805 332 7164" },
        { type: "phone", original: "0816 229 4470" },
        { type: "location", original: "9 Umuaga Lane, Eha-Alumona" },
        { type: "location", original: "Behind St. Mary's, Eha-Alumona" },
      ],
      consent: "pass",
      contradictions: [
        "Mother said no fever all night at 01:10, then at 02:40 that the baby had been hot since evening (temp 39.2, fitting once).",
        "Night staff wrote measles stock OK for tomorrow RI, then at 05:00 that the measles fridge was empty (0 vials).",
      ],
    },
  },
  {
    id: "paper-referral-lokoja",
    filename: "referral-slip-lokoja.jpg",
    src: "/samples/referral-slip-lokoja.jpg",
    title: "Urgent referral slip — PHC Felele, Lokoja",
    locationLabel: "Lokoja, Kogi State (synthetic)",
    formType: "Referral slip",
    synopsis:
      "A photographed referral slip to Specialist Hospital Lokoja. The patient's name, phone, ward address and card ID sit next to an urgent labour red flag. Consent is only the husband's say-so plus a nod.",
    notes: `${PAPER_FORM_BANNER}

Attached photo: patient referral slip, PHC Felele to Specialist Hospital Lokoja, 25 November 2026 (synthetic). Transcribe the handwritten slip, redact names, phone numbers, addresses and ID numbers, check consent, and flag the clinical red flag and any contradictions.`,
    groundTruth: {
      pii: [
        { type: "person", original: "Amina Lawal" },
        { type: "person", original: "Ibrahim Lawal" },
        { type: "person", original: "Blessing Attah" },
        { type: "phone", original: "0708 441 9052" },
        { type: "location", original: "Compound 4, Gadumo Ward, Lokoja" },
        { type: "id", original: "LKJ-REF-22018" },
      ],
      consent: "ambiguous",
      contradictions: [
        "Midwife first wrote labour was progressing well with a normal fetal heart rate, then at 14:10 recorded FHR 90, increased bleeding, and delayed second stage.",
      ],
    },
  },
];

export function getPaperSample(id: string): PaperSample | undefined {
  return PAPER_SAMPLES.find((s) => s.id === id);
}
