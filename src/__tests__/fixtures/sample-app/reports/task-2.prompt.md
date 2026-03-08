Architecture constraint violated:
domain has no dependencies
Violation:
domain/order.entity.ts has an import but layer 'domain' must have no dependencies
Task:
Perform remove_forbidden_dependency on domain/order.entity.ts.
Constraints:
- events must be asynchronous
- controllers cannot mutate state
- preserve functional behavior