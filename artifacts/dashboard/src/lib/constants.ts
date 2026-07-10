export const PIPELINE_STATUSES = [
  { id: "10_Raw_Scraped", label: "Raw Scraped", color: "bg-gray-100 text-gray-700 border-gray-300" },
  { id: "20_Audit_Passed", label: "Audit Passed", color: "bg-blue-100 text-blue-700 border-blue-300" },
  { id: "30_Ready_for_Outreach", label: "Ready for Outreach", color: "bg-primary/10 text-primary border-primary/30" },
  { id: "00_Discarded", label: "Discarded", color: "bg-red-100 text-red-700 border-red-300" },
  { id: "99_Manual_Review", label: "Manual Review", color: "bg-yellow-100 text-yellow-700 border-yellow-300" },
];

export function getStatusColor(statusId: string) {
  const status = PIPELINE_STATUSES.find((s) => s.id === statusId);
  return status?.color || "bg-gray-100 text-gray-700 border-gray-300";
}

export function getStatusLabel(statusId: string) {
  const status = PIPELINE_STATUSES.find((s) => s.id === statusId);
  return status?.label || statusId;
}
