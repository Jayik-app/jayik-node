/** Stable status codes, found in an order's `status.name`. */
export const OrderStatus = {
  PENDING: 'Pending',
  AWAITING_PICKUP: 'AwaitingPickup',
  PICKUP_DELAYED: 'PickupDelayed',
  CANCELLED_BY_MERCHANT: 'CancelledByMerchant',
  IN_TRANSIT: 'InTransit',
  IN_DELIVERY_COMPANY_WAREHOUSE: 'InDeliveryCompanyWarehouse',
  RECEIVED: 'Received',
  HAND_OVER: 'HandOver',
  DELAYED: 'Delayed',
  RE_DELIVERY: 'ReDelivery',
  DELIVERED: 'Delivered',
  RETURNED: 'Returned',
  RETURNED_TO_COMPANY: 'ReturnedToCompany',
  ON_THE_WAY_TO_MERCHANT_WAREHOUSE: 'OnTheWayToMerchantWarehouse',
  RETURNED_TO_MAIN_WAREHOUSE: 'ReturnedToMainWarehouse',
  CANCELLED: 'Cancelled',
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

/** Statuses in which the merchant may still cancel the order. */
export const CANCELLABLE_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.AWAITING_PICKUP,
  OrderStatus.PICKUP_DELAYED,
];

export const DeliveryType = {
  NORMAL: 0,
  /** Express ("fawri"). May require district_id on the order. */
  FAWRI: 1,
} as const;

export type DeliveryType = (typeof DeliveryType)[keyof typeof DeliveryType];

/** Values of the `opration` key in webhook bodies. */
export const WebhookOperation = {
  CREATED: 'created',
  UPDATED: 'updated',
  ASSIGNED: 'assigned',
  DELETED: 'deleted',
  RESTORED: 'restored',
  FORCE_DELETED: 'forceDeleted',
} as const;

export type WebhookOperation = (typeof WebhookOperation)[keyof typeof WebhookOperation];
