import https from "node:https";
import { save } from "../infrastructure/repository.js";

export class OrderEntity {
  status = "PENDING";

  markPaid() {
    this.status = "PAID";
    https.request("https://example.com");
    save(this);
  }
}
