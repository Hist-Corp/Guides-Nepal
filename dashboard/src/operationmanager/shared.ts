import axios from "axios";
import type { BadgeVariant } from "../components/Badge";

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item: any) => (typeof item === "string" ? item : item?.msg || JSON.stringify(item)))
        .join(" ");
    }
    if (detail && typeof detail === "object" && "msg" in detail) {
      return String((detail as { msg?: string }).msg);
    }
  }
  return fallback;
}

export function formatMoney(value: number | null | undefined, currency = "EUR"): string {
  const amount = Number(value ?? 0);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "EUR",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export const STATUS_VARIANT: Record<string, BadgeVariant> = {
  success: "success",
  paid: "success",
  completed: "success",
  available: "success",
  assigned: "info",
  accepted: "info",
  booked: "info",
  upcoming: "warning",
  pending: "warning",
  unpaid: "warning",
  failed: "danger",
  cancelled: "danger",
  rejected: "danger",
  refunded: "archived",
  unavailable: "archived",
};
