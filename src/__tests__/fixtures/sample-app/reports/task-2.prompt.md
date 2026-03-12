Architecture constraint violated:
adapter http.adapter.ts in adapters implements scheduling.port.ts
Violation:
adapters/http.adapter.ts does not implement port 'scheduling.port.ts' exports: schedule
Task:
Perform repair_architecture_violation on adapters/http.adapter.ts.
Constraints:
- events must be asynchronous
- controllers cannot mutate state
- preserve functional behavior