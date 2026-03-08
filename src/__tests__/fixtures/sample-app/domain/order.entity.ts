import { save } from "../infrastructure/repository";

export class OrderEntity {
  status = "PENDING";

  markPaid() {
    this.status = "PAID";
    save(this);
  }
}
