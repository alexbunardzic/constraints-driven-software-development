export async function dispatch(jobName: string) {
  return { jobName, transport: "http" };
}
