Architecture constraint violated:
usecases imports are restricted by ACL
Violation:
usecases/create-order.usecase.ts imports '..' which is not an allowed dependency
Task:
Perform remove_forbidden_dependency on usecases/create-order.usecase.ts.
Constraints:
- events must be asynchronous
- controllers cannot mutate state
- preserve functional behavior