import { Order } from "./order";

export async function checkout(orderId: string) {
  const order = new Order(orderId);
  order.markPaid();
  // BUG: forgot to publish domain event
  return order;
}
