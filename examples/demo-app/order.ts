export class Order {
  public status = "PENDING";

  constructor(public id: string) {}

  markPaid() {
    this.status = "PAID";
  }
}
