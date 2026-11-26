import type { QueryValue } from './client';

/** A record exactly as the API sends it (snake_case keys). */
export type JayikRecord = Record<string, any>;

export interface OrderItemInput {
  attribute_id?: string;
  name?: string;
  weight?: number;
  unit?: string;
  count?: number;
  [key: string]: unknown;
}

export interface CreateOrderInput {
  customer_phone: string;
  customer_address: string;
  /** IQD to collect; 0 for prepaid. */
  amount: number;
  /** One of your categories. */
  order_category_id: string;
  /** Governorate UUID or its `number`. */
  governorate_id: string | number;
  customer_name?: string;
  /** Your own tracking number; generated when omitted. */
  tr?: string;
  /** Pickup point; must be yours. */
  warehouse_id?: string;
  /** Needed for fawri when the account has a fawri price list. */
  district_id?: string;
  /** 0 normal (default), 1 fawri / express. See DeliveryType. */
  delivery_type?: 0 | 1;
  notes?: string;
  business_name?: string;
  /** "lat,lng", e.g. "33.312805,44.361488". */
  destination_coordinate?: string;
  total_products?: number;
  /** Date objects are formatted as "YYYY-MM-DD HH:MM:SS" in local time. */
  scheduled_delivery_date_from?: Date | string;
  /** Must be after `_from`. */
  scheduled_delivery_date_to?: Date | string;
  invoice_url?: string;
  order_items?: OrderItemInput[];
  [key: string]: unknown;
}

/** Batch orders also require `tr` and `customer_name`, and a governorate UUID. */
export interface CreateBatchOrderInput extends CreateOrderInput {
  tr: string;
  customer_name: string;
  governorate_id: string;
}

export type OrderInclude =
  | 'status'
  | 'customer'
  | 'governorate'
  | 'district'
  | 'warehouse'
  | 'orderCategory'
  | 'orderItems'
  | 'orderItems.attribute'
  | 'merchant'
  | 'history.merchant'
  | 'driverRate'
  | 'amountChanges'
  | 'financial'
  | (string & {});

export type Include = OrderInclude[] | string;

type FilterValue = string | number | ReadonlyArray<string | number> | null | undefined;

export interface OrderFilter {
  tr?: FilterValue;
  uuid?: FilterValue;
  status_id?: FilterValue;
  not_status_id?: FilterValue;
  governorate_id?: FilterValue;
  warehouse_id?: FilterValue;
  order_category_id?: FilterValue;
  delivery_type?: FilterValue;
  'customer.phone'?: FilterValue;
  'customer.name'?: FilterValue;
  'customer.address'?: FilterValue;
  amount?: FilterValue;
  [key: string]: QueryValue;
}

export interface ListOrdersQuery {
  /** Default 15, max 500. */
  take?: number;
  page?: number;
  /** Dates filtering on last update; send `from` and `to` together. */
  from?: string;
  to?: string;
  /** Skips the total count (faster). */
  simple?: boolean;
  /** e.g. "-created_at" ("-" = descending). */
  sort?: string;
  include?: Include;
  filter?: OrderFilter;
  [key: string]: QueryValue;
}

export interface WarehouseInput {
  name?: string;
  address?: string;
  lat?: number | string;
  long?: number | string;
  /** UUID or number. */
  governorate_id?: string | number | null;
  phone?: string | null;
  secondary_phone?: string | null;
  /** HH:MM */
  availability_times_from?: string | null;
  /** HH:MM */
  availability_times_to?: string | null;
  /** Your own reference. */
  site_id?: string | null;
  [key: string]: unknown;
}

export type CreateWarehouseInput = WarehouseInput & { name: string; address: string };

export type DayName = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

export type BusinessHoursInput = Partial<
  Record<DayName, { is_closed?: boolean; opens_at?: string; closes_at?: string }>
>;
