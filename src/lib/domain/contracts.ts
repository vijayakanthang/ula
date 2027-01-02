import type { Trip, Props } from "./model";
export type Listing = {
  saved?: boolean;
  savedOpen?: boolean;
  reported?: boolean;
  pending?: boolean;
  id: string;
  place: string;
  story?: {
    names?: string[];
    days?: number;
    travellers?: number;
    publishedAt?: number;
    verified?: boolean;
    total?: number;
    clones?: number;
    stays?: string;
    packing?: string;
    title: string;
    text: string;
    plan: { title: string; day: number; food?: boolean }[];
    cost: number;
    photos: string[];
  };
  open?: { title: string; seats: number; details: string; cost: number };
};
export type Action = (action: string, data?: any) => Promise<any>;
export type Session = {
  user?: {
    staff?: boolean;
    phoneVerified?: boolean;
    emailEnabled?: boolean;
    verified?: boolean;
    googleOnly?: boolean;
    googleVerifiedUntil?: number;
    id: string;
    name: string;
  };
  blocked?: { id: string; place: string }[];
  withdrawals?: { id: string; place: string }[];
  reviews?: { listing: Listing; hidden: boolean; reasons: string[] }[];
  trips: Trip[];
  listings: Listing[];
};
export type Shared = Props & { act: Action; session: Session; invite: string };
