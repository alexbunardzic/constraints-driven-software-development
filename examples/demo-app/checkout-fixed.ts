import { Order } from "./order";
import { publish } from "./events";

export async function checkout(orderId: string) {
  const order = new Order(orderId);
  order.markPaid();
  await publish("OrderPaid", { orderId });
  return order;
}
