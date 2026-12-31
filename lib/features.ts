import {
  BanknoteArrowUp,
  CalendarClock,
  ChartNoAxesColumn,
  Download,
  EyeOff,
  Landmark,
  Mail,
  ReceiptText,
  Split,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type Feature = {
  id: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
};

/**
 * Every entry here is a capability the app actually ships, per the App Store
 * description in store/app-store-metadata.md. Do not add aspirational ones.
 */
export const features: Feature[] = [
  {
    id: "envelopes",
    title: "Give every dollar a job",
    blurb:
      "Rent, groceries, gas, school lunches: each gets an envelope. Standing in the store wondering whether you can afford something, the answer is a number rather than a guess.",
    icon: Mail,
  },
  {
    id: "split-income",
    title: "Pay that sorts itself",
    blurb:
      "Tell Sidecar about your paycheck once. Fixed amounts for the bills that don't move, percentages for everything else.",
    icon: BanknoteArrowUp,
  },
  {
    id: "schedule",
    title: "Bills that post themselves",
    blurb:
      "Scheduled income and bills land on their due date and divide the same way every time. See the next thirty days before they happen.",
    icon: CalendarClock,
  },
  {
    id: "split-expense",
    title: "Split one trip properly",
    blurb:
      "One big grocery run is rarely one category. Split it across as many envelopes as it deserves.",
    icon: Split,
  },
  {
    id: "activity",
    title: "A ledger you can read",
    blurb:
      "Every entry grouped by day with a running balance. Split purchases expand to show where each piece landed.",
    icon: ReceiptText,
  },
  {
    id: "reports",
    title: "Watch where it actually goes",
    blurb:
      "Spending by envelope over a week, a month or a quarter, measured against the last.",
    icon: ChartNoAxesColumn,
  },
  {
    id: "shared",
    title: "Built for two",
    blurb:
      "Share a budget and you both see the same numbers, updating live. Remove someone and their access ends immediately.",
    icon: Users,
  },
  {
    id: "export",
    title: "Your data leaves when you do",
    blurb:
      "Export every transaction to CSV whenever you want it. Delete your account from Settings and your budgets go with it.",
    icon: Download,
  },
  {
    id: "no-bank",
    title: "No bank connection",
    blurb:
      "Nothing is imported, and we never ask for banking credentials. You enter what you spend, a few seconds a day.",
    icon: Landmark,
  },
  {
    id: "no-tracking",
    title: "No ads, no tracking",
    blurb:
      "No advertising, no analytics, no third-party trackers. We don't collect anything to sell.",
    icon: EyeOff,
  },
];

/** The seven App Store screens, in the order a budget gets used. */
export const screenshots = [
  { id: "home", src: "/device/home.webp", label: "Home", caption: "Every dollar gets a job.", alt: "The Home screen: total on hand, what is unallocated, and the envelopes" },
  { id: "envelopes", src: "/device/envelopes.webp", label: "Envelope", caption: "See what's left before you spend.", alt: "The Groceries envelope, showing what is left in it and what it was spent on" },
  { id: "split-income", src: "/device/split-income.webp", label: "Paycheck", caption: "Divide your pay automatically.", alt: "A paycheck divided across envelopes: fixed amounts first, then percentages" },
  { id: "schedule", src: "/device/schedule.webp", label: "Upcoming", caption: "Bills and paychecks post themselves.", alt: "The Upcoming screen: a 30-day balance chart above the scheduled bills and paychecks" },
  { id: "split-expense", src: "/device/split-expense.webp", label: "Split", caption: "Split one grocery run across several envelopes.", alt: "A Costco purchase split between Groceries and Kids" },
  { id: "activity", src: "/device/activity.webp", label: "Activity", caption: "And see exactly where it landed.", alt: "The Activity screen, every entry with a running balance" },
  { id: "reports", src: "/device/reports.webp", label: "Reports", caption: "Watch where it actually goes.", alt: "The Reports screen: spending this pay period, by day and by envelope" },
] as const;
