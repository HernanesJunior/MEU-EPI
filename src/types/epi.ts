import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'manager' | 'worker';
export type MemberStatus = 'active' | 'away' | 'terminated';
export type AppMode = 'client';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'delivered';

export interface UserProfile {
  uid: string;
  name: string;
  email?: string;
  phone?: string;
  organizationId: string;
  role: UserRole;
  status: MemberStatus;
  sector?: string;
  mode: AppMode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Organization {
  id: string;
  name: string;
  sector: string;
  sectors?: string[];
  ownerId: string;
  mode: AppMode;
  googleSheetId?: string;
  googleSheetName?: string;
  excelItemId?: string;
  excelFileName?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  orgOwnerId: string;
  linkedUid?: string;
  inviteId?: string;
  name: string;
  email?: string;
  phone?: string;
  sector: string;
  role: UserRole;
  status: MemberStatus;
  mode: AppMode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CatalogItem {
  id: string;
  organizationId: string;
  orgOwnerId: string;
  name: string;
  category: string;
  ca: string;
  sizes: string[];
  maxQuantity: number;
  recommendedForPowderCoating: boolean;
  description?: string;
  imageUrl?: string;
  stockQuantity?: number;
  minStockAlert?: number;
  active: boolean;
  mode: AppMode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RequestLineItem {
  epiId: string;
  epiName: string;
  ca: string;
  category: string;
  size: string;
  quantity: number;
}

export interface EpiRequest {
  id: string;
  organizationId: string;
  orgOwnerId: string;
  requesterId: string;
  requesterName: string;
  requesterPhone?: string;
  sector: string;
  items: RequestLineItem[];
  status: RequestStatus;
  workerNotes?: string;
  managerNotes?: string;
  reviewedBy?: string;
  mode: AppMode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  reviewedAt?: Timestamp;
  deliveredAt?: Timestamp;
}

export interface InviteToken {
  id: string;
  organizationId: string;
  organizationName: string;
  orgOwnerId: string;
  sector: string;
  role: UserRole;
  createdBy: string;
  used: boolean;
  usedBy?: string;
  mode: AppMode;
  createdAt: Timestamp;
  usedAt?: Timestamp;
}
