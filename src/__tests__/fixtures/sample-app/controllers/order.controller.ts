import { createOrder } from "../usecases/create-order.usecase.js";

export async function createOrderController() {
  const result = await createOrder("1");
  const localState = "updated";
  return { result, localState };
}
