export type Role = 'admin' | 'advisor';
export type LotStatus = 'available' | 'offered' | 'separated' | 'sold';
export type OfferStatus = 'pending' | 'accepted' | 'abandoned';
export type DiscountType = 'none' | 'percent' | 'fixed';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface Lot {
  id: string;
  block: string;
  number: string;
  areaM2: number;
  price: number;
  pricePerM2: number;
  registration: string | null;
  notes: string | null;
  status: LotStatus;
}

export interface Installment {
  id: string;
  seq: number;
  kind: 'separation' | 'initial' | 'ordinary';
  dueDate: string;
  amount: number;
  paid: boolean;
  paidAt: string | null;
}

export interface Offer {
  id: string;
  offerNumber: string;
  lotId: string;
  lotBlock: string;
  lotNumber: string;
  lotAreaM2?: number;
  clientName: string;
  clientDocument: string;
  clientEmail: string | null;
  clientPhone: string | null;
  listPrice: number;
  discountType: DiscountType;
  discountValue: number;
  finalPrice: number;
  separationAmount: number;
  initialPercent: number;
  initialInstallments: number;
  ordinaryInstallments: number;
  startDate: string;
  status: OfferStatus;
  notes: string | null;
  createdAt: string;
  createdByName: string | null;
  paidTotal: number;
  installments?: Installment[];
}

export interface PaymentPlan {
  listPrice: number;
  discountAmount: number;
  finalPrice: number;
  initialTotal: number;
  financedTotal: number;
  installments: Omit<Installment, 'id' | 'paid' | 'paidAt'>[];
}

export interface Dashboard {
  totalLots: number;
  byStatus: Record<LotStatus, number>;
  projectedValue: number;
  achievedValue: number;
  collectedValue: number;
  progressPercent: number;
  byBlock: { block: string; total: number; committed: number }[];
  upcomingInstallments: { offerId: string; offerNumber: string; clientName: string; lot: string; dueDate: string; amount: number }[];
}

export interface Appointment {
  id: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  clientName: string | null;
  notes: string | null;
  lotId: string | null;
  lotBlock: string | null;
  lotNumber: string | null;
  createdBy: string | null;
}
