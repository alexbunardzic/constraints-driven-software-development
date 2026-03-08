import { OrderEntity } from "../domain/order.entity";

export async function createOrder(id: string) {
  const order = new OrderEntity();
  order.markPaid();
  return order;
}
