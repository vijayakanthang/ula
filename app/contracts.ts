import type { Trip, Props } from "./model";
export type Listing = {
  pending?: boolean;
  id: string;
  place: string;
  story?: {
    title: string;
    text: string;
    plan: { title: string; day: number }[];
    cost: number;
    photos: string[];
  };
  open?: { title: string; seats: number; details: string; cost: number };
};
export type Action = (action: string, data?: any) => Promise<void>;
export type Session = {
  user?: { id: string; name: string };
  trips: Trip[];
  listings: Listing[];
};
export type Shared = Props & { act: Action; session: Session; invite: string };
