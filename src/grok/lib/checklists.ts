export const CHECKLIST_KEY = "visahobe-checklists-v1";

export const COUNTRY_CHECKLISTS: Record<string, string[]> = {
  au: [
    "Valid Passport (6+ months)",
    "Skills Assessment / Qualification",
    "IELTS / PTE English Score",
    "Employer Nomination (TRN / Subclass 482)",
    "Police Clearance Certificate",
    "Health Exam (HAP ID)",
    "6-Month Bank Statement & Payslips",
  ],
  rs: [
    "Valid Passport (6+ months)",
    "Signed Employment Contract",
    "Work Permit Approval (NSZ)",
    "Police Clearance (Apostilled)",
    "Accommodation / Address Proof",
    "Health Insurance Policy",
  ],
  ru: [
    "Valid Passport (18+ months)",
    "Employer Work Invitation (MVD)",
    "HIV & Medical Clearance Certificate",
    "Police Clearance (Legalized)",
    "Degree / Trade Certificate",
    "Passport Photos (3.5×4.5 matte)",
  ],
  tr: [
    "Valid Passport (6+ months)",
    "Employer Reference & Work Permit",
    "Biometric Photo (white background)",
    "Travel / Health Insurance",
    "6-Month Bank Statement",
    "Round-Trip Flight & Hotel Booking",
  ],
  sg: [
    "Valid Passport (6+ months)",
    "MOM IPA Letter (EP / S Pass)",
    "Verified Degree / Diploma Certificate",
    "Company Job Offer Letter",
    "Medical Examination Report",
    "Recent Payslips / Experience Letter",
  ],
  my: [
    "Valid Passport (18+ months)",
    "ESD / Calling Visa Approval (VDR)",
    "Employment Contract (Stamped)",
    "FOMEMA / GAMCA Medical Clearance",
    "Passport Photos (Blue background)",
    "Academic / Skill Certificates",
  ],
  sa: [
    "Valid Passport (6+ months)",
    "Qiwa / Wakala Job Contract",
    "GAMCA (Wafid) Medical Fit Report",
    "Police Clearance (MOFA Attested)",
    "MOFA Visa Slip (Enjaz)",
    "Experience & Trade Certificate",
  ],
  bh: [
    "Valid Passport (6+ months)",
    "LMRA Work Permit Approval",
    "Signed Employment Offer Letter",
    "GAMCA Medical Fit Certificate",
    "Police Clearance Certificate",
    "Passport Photo (White background)",
  ],
};

export const COUNTRY_CODES: Record<string, { code: string; bn: string; flag: string; name: string; color: string }> = {
  au: { code: "AU", bn: "অস্ট্রেলিয়া", flag: "🇦🇺", name: "Australia", color: "#0a84ff" },
  rs: { code: "RS", bn: "সার্বিয়া", flag: "🇷🇸", name: "Serbia", color: "#5e5ce6" },
  ru: { code: "RU", bn: "রাশিয়া", flag: "🇷🇺", name: "Russia", color: "#bf5af2" },
  tr: { code: "TR", bn: "তুরস্ক", flag: "🇹🇷", name: "Turkey", color: "#ff3b30" },
  sg: { code: "SG", bn: "সিঙ্গাপুর", flag: "🇸🇬", name: "Singapore", color: "#34c759" },
  my: { code: "MY", bn: "মালয়েশিয়া", flag: "🇲🇾", name: "Malaysia", color: "#ff9500" },
  sa: { code: "SA", bn: "সৌদি আরব", flag: "🇸🇦", name: "Saudi Arabia", color: "#00b894" },
  bh: { code: "BH", bn: "বাহরাইন", flag: "🇧🇭", name: "Bahrain", color: "#e11d48" },
};

export function loadChecklists(): Record<string, Record<string, boolean>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
