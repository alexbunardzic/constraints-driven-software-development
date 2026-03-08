import { createOrder } from "../usecases/create-order.usecase";

export async function createOrderController() {
  const result = await createOrder("1");
  const localState = "updated";
  return { result, localState };
}
