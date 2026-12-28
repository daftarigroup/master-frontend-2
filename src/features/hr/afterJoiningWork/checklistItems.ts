// All possible standard onboarding items — global settings toggle these on/off.
// Shared with the sidebar badge, which sends these keys to the count endpoint.
export const ALL_STANDARD_ITEMS: { key: string; label: string }[] = [
  { key: 'salarySlipChecked', label: 'Check Salary Slip & Resume Copy' },
  { key: 'offerLetterReceived', label: 'Offer Letter Received' },
  { key: 'joiningLetterIssued', label: 'Joining Letter Issued' },
  { key: 'welcomeMeeting', label: 'Welcome Meeting' },
  { key: 'biometricAccess', label: 'Biometric Access' },
  { key: 'idCardIssued', label: 'ID Card Issued' },
  { key: 'companyDirectory', label: 'Company Directory' },
];
