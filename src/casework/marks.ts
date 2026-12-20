export const marks = {
  "UK trademark review": "UK IPO · https://www.gov.uk/search-for-trademark",
  "Pakistan trademark review":
    "IPO Pakistan · https://ipo.gov.pk/trademark_faqs · Include Urdu and Roman spelling variants where relevant. Escalate any paid search",
  "EU trademark review":
    "EUIPO · https://www.euipo.europa.eu/en/trade-marks/before-applying/availability · Review TMview and relevant national rights",
  "USA trademark review":
    "USPTO · https://www.uspto.gov/trademarks/search · Flag state and marketplace use and maintenance evidence for adviser review",
};
export const markBrief =
  "Trade mark review. Confirm territory relevance and legal owner first. List the exact name, logo versions, slogans, goods, services and proposed Nice classes. Record dated exact and similar searches, variants, evidence links and possible conflicts. Escalate for legal review. Record application and registration numbers separately, status, objections, opposition dates, maintenance and expiry. Add verified deadlines as Renewal entries with a named owner. Record non-applicability with reasons. No clearance assumption, filing, payment or contact without separate approval.";
export function markKey(key: string, label: string) {
  if (!Object.prototype.hasOwnProperty.call(marks, key) || !label.trim())
    return key;
  return (
    key +
    " · " +
    label.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase()
  );
}
export function reviewKey(key: string) {
  const base = key.split(" · ")[0];
  return Object.prototype.hasOwnProperty.call(marks, base) ? base : key;
}
