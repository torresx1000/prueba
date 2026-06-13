import type { ObjectId } from "mongodb";
import type { WithoutId } from "mongodb";

export type UserRole = "user" | "admin";

export type UserDocument = {
  _id: ObjectId;
  dni: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
};

export type TicketDocument = {
  _id: ObjectId;
  code: string;
  buyerId: ObjectId;
  eventName: string;
  purchasedAt: Date;
  paidPriceCents: number;
};

export type EventConfigDocument = {
  _id: "event-config";
  eventName: string;
  eventDate: Date;
  capacity: number;
  basePriceCents: number;
  incrementCents: number;
  soldCount: number;
};

export type PublicUser = {
  id: string;
  dni: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
};

export type PublicTicket = {
  id: string;
  code: string;
  eventName: string;
  purchasedAt: string;
  paidPrice: number;
  buyer: {
    dni: string;
    firstName: string;
    lastName: string;
    email: string;
  };
};

export type UserInsert = WithoutId<UserDocument>;
export type TicketInsert = WithoutId<TicketDocument>;

export type PageResult<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
};
