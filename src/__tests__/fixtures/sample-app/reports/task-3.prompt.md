Architecture constraint violated:
controllers imports are restricted by ACL
Violation:
controllers/order.controller.ts imports '..' which is not an allowed dependency
Task:
Perform remove_forbidden_dependency on controllers/order.controller.ts.
Constraints:
- events must be asynchronous
- controllers cannot mutate state
- preserve functional behavior