import { OrderEntity } from "../domain/order.entity.js";

export async function createOrder(id: string) {
  const order = new OrderEntity();
  order.markPaid();
  return order;
}
