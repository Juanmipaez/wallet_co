import {
  BanknoteIcon,
  CircleEllipsisIcon,
  CreditCardIcon,
  HandCoinsIcon,
  LandmarkIcon,
  LockKeyholeIcon,
  PiggyBankIcon,
  SmartphoneIcon,
  TrendingUpIcon,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

import type { AccountType } from "@/lib/finance/accounts";

const ICONS: Record<AccountType, LucideIcon> = {
  cash: BanknoteIcon,
  savings: PiggyBankIcon,
  checking: LandmarkIcon,
  wallet: SmartphoneIcon,
  credit_card: CreditCardIcon,
  loan: HandCoinsIcon,
  cdt: LockKeyholeIcon,
  investment: TrendingUpIcon,
  other: CircleEllipsisIcon,
};

export function AccountTypeIcon({ type, ...props }: { type: AccountType } & LucideProps) {
  const Icon = ICONS[type];
  return <Icon aria-hidden {...props} />;
}
