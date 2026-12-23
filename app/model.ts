export type Member = {
  upi?: string;
  id: string;
  name: string;
  role: "Leader" | "Co-leader" | "Member" | "Guest";
};
export type Trip = {
  self?: string;
  code?: string;
  claims?: Record<string, string>;
  revision?: number;
  id: string;
  name: string;
  place: string;
  start: string;
  end: string;
  stage: string;
  members: Member[];
  expenses: any[];
  payments: any[];
  budget: any;
  stops: any[];
  items: any[];
  notes: any[];
  messages: any[];
  photos: any[];
  story?: any;
  open?: any;
  requests: any[];
  tracker?: string;
};
export type Props = {
  trip: Trip;
  me: Member;
  update: (patch: Partial<Trip>) => void;
  go: (page: string) => void;
};
export const uid = () => crypto.randomUUID();
