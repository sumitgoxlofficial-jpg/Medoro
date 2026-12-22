import type { StaffRoleId } from "@/staff/constants";

export type View = "overview" | "employees" | "commission" | "leads" | "sales" | "payouts" | "partners" | "oppartners" | "customers" | "tickets" | "coupons" | "catalogue" | "seo" | "growth";
export const NAV: Record<StaffRoleId, [View, string][]> = {
  super_admin: [["overview", "Overview"], ["employees", "Employees"], ["commission", "Commission"], ["leads", "Sales pipeline"], ["sales", "All sales"], ["payouts", "Payouts"], ["partners", "Reference partners"], ["oppartners", "Operating partners"], ["customers", "Customers"], ["tickets", "Support tickets"], ["coupons", "Coupons"], ["catalogue", "Medicine catalogue"], ["seo", "SEO & AI search"]],
  sales: [["leads", "Pipeline"], ["sales", "My sales & commission"], ["payouts", "Payouts"], ["customers", "My customers"]],
  care: [["tickets", "Support tickets"], ["customers", "Customers"]],
  partner: [["sales", "My referrals & earnings"], ["payouts", "Payouts"]],
  employee: [], // HRMS only: never reaches the console
};
export const ROLES_FOR: Record<View, StaffRoleId[]> = {
  overview: ["super_admin"], employees: ["super_admin"], commission: ["super_admin"], leads: ["super_admin", "sales"], sales: ["super_admin", "sales", "partner"],
  payouts: ["super_admin", "sales", "partner"], partners: ["super_admin"], oppartners: ["super_admin"], customers: ["super_admin", "sales", "care"], tickets: ["super_admin", "care"], coupons: ["super_admin"], catalogue: ["super_admin"], seo: ["super_admin"],
  growth: ["super_admin", "sales", "care"], // and only with a Growth role (checked in the growth layout)
};
